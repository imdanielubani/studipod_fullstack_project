import type { ConfigType } from '@nestjs/config';
import { hmacDigest } from '../../common/utils/secure-token';
import type { jwtConfig } from '../../config/jwt.config';
import type { PrismaService } from '../../database/prisma.service';
import type { CandidateAuthEmails } from './candidate-auth.emails';
import { CandidateEmailVerificationService } from './candidate-email-verification.service';

const SECRET = 'unit-test-refresh-secret';
const USER_ID = '0190a000-0000-7000-8000-000000000001';
const CODE = '123456';

function user(emailVerifiedAt: Date | null) {
  return {
    id: USER_ID,
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    status: 'ACTIVE',
    emailVerifiedAt,
    onboardingCompletedAt: null,
    homeIntroSeenAt: null,
    photoKey: null,
    plan: 'FREE',
  };
}

function setup(options: { transitioned: number }) {
  const challenge = {
    userId: USER_ID,
    codeDigest: hmacDigest(SECRET, `verify:${USER_ID}:${CODE}`),
    expiresAt: new Date(Date.now() + 60_000),
    failedAttempts: 0,
    lockedUntil: null,
  };
  const updateMany = jest.fn(() => Promise.resolve({ count: options.transitioned }));
  const prisma = {
    user: {
      findUnique: jest.fn(() => Promise.resolve({ ...user(null), emailVerification: challenge })),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(user(new Date()))),
      updateMany,
    },
    userEmailVerification: {
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  };
  const emails = {
    deliverLater: jest.fn(),
    accountVerified: jest.fn(() => Promise.resolve({})),
  };
  const service = new CandidateEmailVerificationService(
    prisma as unknown as PrismaService,
    emails as unknown as CandidateAuthEmails,
    { candidate: { refreshSecret: SECRET } } as unknown as ConfigType<typeof jwtConfig>,
  );
  return { service, prisma, emails, updateMany };
}

describe('CandidateEmailVerificationService.verify', () => {
  it('sends "email verified" once, when this request verified the account', async () => {
    const { service, emails, updateMany } = setup({ transitioned: 1 });
    const view = await service.verify(USER_ID, CODE);
    expect(view.emailVerified).toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: USER_ID, emailVerifiedAt: null },
      data: { emailVerifiedAt: expect.any(Date) as unknown },
    });
    expect(emails.accountVerified).toHaveBeenCalledTimes(1);
    expect(emails.deliverLater).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when a parallel request verified it first', async () => {
    const { service, emails } = setup({ transitioned: 0 });
    const view = await service.verify(USER_ID, CODE);
    expect(view.emailVerified).toBe(true);
    expect(emails.deliverLater).not.toHaveBeenCalled();
  });

  it('sends nothing to an account that is already verified', async () => {
    const { service, emails, prisma } = setup({ transitioned: 1 });
    prisma.user.findUnique.mockResolvedValueOnce({
      ...user(new Date()),
      emailVerification: null,
    } as never);
    await service.verify(USER_ID, CODE);
    expect(emails.deliverLater).not.toHaveBeenCalled();
  });
});

describe('CandidateEmailVerificationService.issueCode', () => {
  function tx(rotated: number, existing: boolean) {
    return {
      userEmailVerification: {
        updateMany: jest.fn(() => Promise.resolve({ count: rotated })),
        findUnique: jest.fn(() => Promise.resolve(existing ? { userId: USER_ID } : null)),
        create: jest.fn(() => Promise.resolve({})),
      },
    };
  }
  const now = new Date('2026-12-13T12:00:00.000Z');

  it('replaces the code once the resend cooldown has passed, valid 24 hours', async () => {
    const { service } = setup({ transitioned: 1 });
    const client = tx(1, true);
    const code = await service.issueCode(client as never, USER_ID, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(client.userEmailVerification.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, sentAt: { lte: new Date('2026-12-13T11:59:00.000Z') } },
      data: {
        codeDigest: hmacDigest(SECRET, `verify:${USER_ID}:${code ?? ''}`),
        expiresAt: new Date('2026-12-14T12:00:00.000Z'),
        sentAt: now,
      },
    });
    expect(client.userEmailVerification.create).not.toHaveBeenCalled();
  });

  it('refuses while a code was sent less than a minute ago', async () => {
    const { service } = setup({ transitioned: 1 });
    await expect(service.issueCode(tx(0, true) as never, USER_ID, now)).resolves.toBeNull();
  });

  it('creates a code when the account has none', async () => {
    const { service } = setup({ transitioned: 1 });
    const client = tx(0, false);
    await expect(service.issueCode(client as never, USER_ID, now)).resolves.toMatch(/^\d{6}$/);
    expect(client.userEmailVerification.create).toHaveBeenCalledTimes(1);
  });
});
