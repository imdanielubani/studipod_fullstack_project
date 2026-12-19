import type { PrismaService } from '../../database/prisma.service';
import type { FirebaseAuthVerifier } from '../../integrations/firebase/firebase-auth';
import type { GoogleSignInVerifier } from '../../integrations/google/google-sign-in';
import type { SignInVerification } from '../../integrations/sign-in-identity';
import type { TwoStepSignInService } from '../two-step/two-step-sign-in.service';
import type { CandidateAuthEmails } from './candidate-auth.emails';
import { CandidateSsoService } from './candidate-sso.service';

const CONTEXT = { ip: '127.0.0.1', userAgent: 'jest' } as never;
const VERIFIED: SignInVerification = {
  ok: true,
  identity: {
    provider: 'google',
    subject: 'google-sub-1',
    email: 'amara.okafor@example.com',
    emailVerified: true,
    name: 'Amara Okafor',
  },
};

function account(emailVerifiedAt: Date | null, passwordHash: string | null = null) {
  return {
    id: 'u1',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    status: 'ACTIVE',
    emailVerifiedAt,
    passwordHash,
    onboardingCompletedAt: null,
  };
}

const CHALLENGE = {
  kind: 'two-step',
  challenge: { twoStepRequired: true, challengeToken: 't', expiresAt: '2026-12-19T10:05:00Z' },
} as const;

function setup(state: {
  linked?: unknown;
  existing?: unknown;
  transitioned?: number;
  twoStep?: boolean;
}) {
  const prisma = {
    userIdentity: {
      findUnique: jest.fn(() => Promise.resolve(state.linked ?? null)),
      update: jest.fn(() => Promise.resolve({})),
      create: jest.fn(() => Promise.resolve({})),
    },
    user: {
      findUnique: jest.fn(() => Promise.resolve(state.existing ?? null)),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(account(new Date()))),
      updateMany: jest.fn(() => Promise.resolve({ count: state.transitioned ?? 1 })),
      create: jest.fn(() => Promise.resolve(account(new Date()))),
    },
  };
  const emails = { deliverLater: jest.fn(), accountVerified: jest.fn(() => Promise.resolve({})) };
  // The real finish refuses accounts that aren't active and answers a challenge with two-step on.
  const signIn = {
    finish: jest.fn((user: { status: string }) =>
      user.status !== 'ACTIVE'
        ? Promise.reject(new Error('ACCOUNT_SUSPENDED'))
        : Promise.resolve(state.twoStep ? CHALLENGE : { kind: 'session', issued: {} }),
    ),
  };
  const service = new CandidateSsoService(
    prisma as unknown as PrismaService,
    {
      isConfigured: () => true,
      verify: () => Promise.resolve(VERIFIED),
    } as unknown as GoogleSignInVerifier,
    {} as FirebaseAuthVerifier,
    signIn as unknown as TwoStepSignInService,
    emails as unknown as CandidateAuthEmails,
  );
  return { service, prisma, emails, signIn };
}

describe('CandidateSsoService: the "email verified" email', () => {
  it('is sent for a new account, created verified', async () => {
    const { service, emails } = setup({});
    await service.logInWithGoogle('code', CONTEXT);
    expect(emails.accountVerified).toHaveBeenCalledTimes(1);
    expect(emails.deliverLater).toHaveBeenCalledTimes(1);
  });

  it('is sent when Google verifies an existing unverified account', async () => {
    const { service, prisma, emails } = setup({ existing: account(null), transitioned: 1 });
    await service.logInWithGoogle('code', CONTEXT);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', emailVerifiedAt: null },
      data: { emailVerifiedAt: expect.any(Date) as unknown },
    });
    expect(emails.deliverLater).toHaveBeenCalledTimes(1);
  });

  it('is not sent when a parallel log in verified the account first', async () => {
    const { service, emails } = setup({ existing: account(null), transitioned: 0 });
    await service.logInWithGoogle('code', CONTEXT);
    expect(emails.deliverLater).not.toHaveBeenCalled();
  });

  it('is not sent for an account that was already verified or a linked log in', async () => {
    const verified = setup({ existing: account(new Date()) });
    await verified.service.logInWithGoogle('code', CONTEXT);
    expect(verified.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(verified.emails.deliverLater).not.toHaveBeenCalled();

    const linked = setup({ linked: { id: 'i1', user: account(new Date()) } });
    await linked.service.logInWithGoogle('code', CONTEXT);
    expect(linked.emails.deliverLater).not.toHaveBeenCalled();
  });

  it('is not sent to a suspended account', async () => {
    const { service, prisma, emails } = setup({ existing: account(null) });
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce({
      ...account(new Date()),
      status: 'SUSPENDED',
    });
    await expect(service.logInWithGoogle('code', CONTEXT)).rejects.toBeDefined();
    expect(emails.deliverLater).not.toHaveBeenCalled();
  });
});

describe('CandidateSsoService: two-step verification', () => {
  it('answers the challenge instead of a session when two-step is on', async () => {
    const { service, signIn } = setup({
      linked: { id: 'i1', user: account(new Date()) },
      twoStep: true,
    });
    await expect(service.logInWithGoogle('code', CONTEXT)).resolves.toEqual(CHALLENGE);
    expect(signIn.finish).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' }), CONTEXT, {
      persistent: true,
    });
  });
});
