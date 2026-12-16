import type { ConfigType } from '@nestjs/config';
import type { jwtConfig } from '../../config/jwt.config';
import type { PrismaService } from '../../database/prisma.service';
import { UserStatus } from '../../database/prisma/generated/client';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import type { AccountPasswordCheck } from './account-password-check';
import type { AccountSettingsEmails } from './account-settings.emails';
import { EmailChangeService } from './email-change.service';

const NOW = new Date('2026-12-15T10:00:00Z');
const USER = {
  id: 'u1',
  email: 'amara.okafor@example.com',
  firstName: 'Amara',
  passwordHash: 'hash',
  status: UserStatus.ACTIVE,
  emailVerifiedAt: NOW,
};

interface SetupOptions {
  readonly user?: Omit<typeof USER, 'passwordHash'> & { passwordHash: string | null };
  readonly taken?: boolean;
  readonly change?: object | null;
}

function setup({ user = USER, taken = false, change = null }: SetupOptions = {}) {
  const tx = {
    userEmailChange: { deleteMany: jest.fn(() => Promise.resolve({ count: 1 })) },
    user: { update: jest.fn(() => Promise.resolve({})) },
    userPasswordResetToken: { updateMany: jest.fn(() => Promise.resolve({ count: 0 })) },
    userEmailVerification: { deleteMany: jest.fn(() => Promise.resolve({ count: 0 })) },
    userSession: { updateMany: jest.fn(() => Promise.resolve({ count: 2 })) },
    pushSubscription: { deleteMany: jest.fn(() => Promise.resolve({ count: 1 })) },
  };
  const prisma = {
    user: {
      findUnique: jest.fn((args: { where: { id?: string; email?: string } }) =>
        Promise.resolve(args.where.id ? user : taken ? { id: 'other' } : null),
      ),
    },
    userEmailChange: {
      upsert: jest.fn((args: { create: Record<string, unknown> }) => Promise.resolve(args.create)),
      findUnique: jest.fn(() => Promise.resolve(change)),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
  };
  const passwords = { confirm: jest.fn(() => Promise.resolve()) };
  const emails = { emailChangeConfirm: jest.fn(), emailChangeNotice: jest.fn() };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const service = new EmailChangeService(
    prisma as unknown as PrismaService,
    passwords as unknown as AccountPasswordCheck,
    emails as unknown as AccountSettingsEmails,
    audit as unknown as AuditLogService,
    { candidate: { refreshSecret: 'secret' } } as unknown as ConfigType<typeof jwtConfig>,
  );
  return { service, prisma, tx, passwords, emails, audit };
}

describe('EmailChangeService.request', () => {
  it('checks the password, stores only a digest and emails both addresses', async () => {
    const { service, prisma, passwords, emails, audit } = setup();
    const pending = await service.request(
      'u1',
      { newEmail: ' Amara@Gmail.com ', password: 'pw' },
      NOW,
    );
    expect(passwords.confirm).toHaveBeenCalledWith(USER.email, 'hash', 'pw');
    expect(pending).toMatchObject({
      email: 'amara@gmail.com',
      expiresAt: '2026-12-16T10:00:00.000Z',
      resendAvailableAt: '2026-12-15T10:01:00.000Z',
    });
    const stored = prisma.userEmailChange.upsert.mock.calls[0]?.[0] as {
      create: { tokenDigest: string };
    };
    const confirmCalls = emails.emailChangeConfirm.mock.calls as unknown as string[][];
    const token = confirmCalls[0]?.[2] ?? '';
    expect(stored.create.tokenDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.create.tokenDigest).not.toBe(token);
    expect(emails.emailChangeConfirm).toHaveBeenCalledWith(
      USER,
      'amara@gmail.com',
      token,
      '24 hours',
    );
    expect(emails.emailChangeNotice).toHaveBeenCalledWith(USER, 'amara@gmail.com', NOW);
    expect(JSON.stringify(audit.recordSafely.mock.calls)).not.toContain('gmail');
  });

  it('refuses accounts without a password, the same address and a taken one', async () => {
    await expect(
      setup({ user: { ...USER, passwordHash: null } }).service.request('u1', {
        newEmail: 'new@example.com',
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_CHANGE_NEEDS_PASSWORD' });
    await expect(
      setup().service.request('u1', { newEmail: 'AMARA.okafor@example.com', password: 'pw' }),
    ).rejects.toMatchObject({ code: 'EMAIL_UNCHANGED' });
    await expect(
      setup({ taken: true }).service.request('u1', { newEmail: 'new@example.com', password: 'pw' }),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_REGISTERED' });
  });
});

describe('EmailChangeService.resend', () => {
  const change = (sentAt: Date, resendCount = 0) => ({
    userId: 'u1',
    newEmail: 'amara@gmail.com',
    sentAt,
    expiresAt: new Date(sentAt.getTime() + 86_400_000),
    resendCount,
    user: USER,
  });

  it('waits a minute between links', async () => {
    const { service } = setup({ change: change(new Date(NOW.getTime() - 30_000)) });
    await expect(service.resend('u1', NOW)).rejects.toMatchObject({ code: 'RESEND_TOO_SOON' });
  });

  it('sends a new link after a minute, at most five times', async () => {
    const ok = setup({ change: change(new Date(NOW.getTime() - 61_000)) });
    await ok.service.resend('u1', NOW);
    expect(ok.emails.emailChangeConfirm).toHaveBeenCalledTimes(1);
    const capped = setup({ change: change(new Date(NOW.getTime() - 61_000), 5) });
    await expect(capped.service.resend('u1', NOW)).rejects.toMatchObject({
      code: 'RESEND_TOO_SOON',
    });
  });

  it('says when nothing is waiting', async () => {
    await expect(setup().service.resend('u1', NOW)).rejects.toMatchObject({
      code: 'NO_EMAIL_CHANGE',
    });
  });
});

describe('EmailChangeService.confirm', () => {
  const waiting = {
    userId: 'u1',
    newEmail: 'amara@gmail.com',
    expiresAt: new Date(NOW.getTime() + 60_000),
    user: USER,
  };

  it('changes the email once and keeps only the session that opened the link', async () => {
    const { service, tx } = setup({ change: waiting });
    const result = await service.confirm('token', { userId: 'u1', sessionId: 's1' }, NOW);
    expect(result).toEqual({ email: 'amara@gmail.com', sessionsEnded: 2 });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { email: 'amara@gmail.com', emailVerifiedAt: NOW },
    });
    expect(tx.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', revokedAt: null, id: { not: 's1' } } }),
    );
    expect(tx.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        OR: [{ session: { is: { revokedAt: { not: null } } } }, { sessionId: null }],
      },
    });
  });

  it('logs out every session when opened signed out or by someone else', async () => {
    const { service, tx } = setup({ change: waiting });
    await service.confirm('token', { userId: 'someone-else', sessionId: 's9' }, NOW);
    expect(tx.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', revokedAt: null } }),
    );
  });

  it('refuses unknown, expired and already used links', async () => {
    await expect(setup().service.confirm('nope', null, NOW)).rejects.toMatchObject({
      code: 'EMAIL_CHANGE_LINK_INVALID',
    });
    const expired = { ...waiting, expiresAt: new Date(NOW.getTime() - 1) };
    await expect(setup({ change: expired }).service.confirm('t', null, NOW)).rejects.toMatchObject({
      code: 'EMAIL_CHANGE_LINK_INVALID',
    });
    const used = setup({ change: waiting });
    used.tx.userEmailChange.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(used.service.confirm('t', null, NOW)).rejects.toMatchObject({
      code: 'EMAIL_CHANGE_LINK_INVALID',
    });
    expect(used.tx.user.update).not.toHaveBeenCalled();
  });
});
