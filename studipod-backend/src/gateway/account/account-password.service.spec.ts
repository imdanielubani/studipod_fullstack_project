import type { PrismaService } from '../../database/prisma.service';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import type { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import type { CandidateAuthEmails } from '../candidate-auth/candidate-auth.emails';
import type { AccountPasswordCheck } from './account-password-check';
import { AccountPasswordService } from './account-password.service';

const NOW = new Date('2026-12-15T10:00:00Z');

function setup(passwordHash: string | null = 'old-hash') {
  const user = { id: 'u1', email: 'amara.okafor@example.com', firstName: 'Amara', passwordHash };
  const tx = {
    user: { update: jest.fn(() => Promise.resolve({})) },
    userPasswordResetToken: { updateMany: jest.fn(() => Promise.resolve({ count: 1 })) },
    userSession: { updateMany: jest.fn(() => Promise.resolve({ count: 2 })) },
    pushSubscription: { deleteMany: jest.fn(() => Promise.resolve({ count: 1 })) },
  };
  const prisma = {
    user: { findUnique: jest.fn(() => Promise.resolve(user)) },
    $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
  };
  const hasher = { hash: jest.fn(() => Promise.resolve('new-hash')) };
  const passwords = { confirm: jest.fn(() => Promise.resolve()) };
  const emails = {
    deliverLater: jest.fn(),
    passwordChangedInSettings: jest.fn(() => Promise.resolve({})),
  };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const service = new AccountPasswordService(
    prisma as unknown as PrismaService,
    hasher as unknown as PasswordHasher,
    passwords as unknown as AccountPasswordCheck,
    emails as unknown as CandidateAuthEmails,
    audit as unknown as AuditLogService,
  );
  return { service, tx, passwords, emails };
}

describe('AccountPasswordService.change', () => {
  it('checks the current password, keeps this device and logs out the others', async () => {
    const { service, tx, passwords, emails } = setup();
    const result = await service.change(
      'u1',
      's1',
      { currentPassword: 'Old#pass1', newPassword: 'New#pass22' },
      NOW,
    );
    expect(result).toEqual({ passwordChangedAt: NOW.toISOString(), sessionsEnded: 2 });
    expect(passwords.confirm).toHaveBeenCalledWith(
      'amara.okafor@example.com',
      'old-hash',
      'Old#pass1',
    );
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { passwordHash: 'new-hash', passwordChangedAt: NOW },
    });
    expect(tx.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', revokedAt: null, id: { not: 's1' } } }),
    );
    // Push stops on the browsers that were logged out.
    expect(tx.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        OR: [{ session: { is: { revokedAt: { not: null } } } }, { sessionId: null }],
      },
    });
    expect(emails.passwordChangedInSettings).toHaveBeenCalled();
  });

  it('refuses the same password and accounts without one', async () => {
    await expect(
      setup().service.change('u1', 's1', {
        currentPassword: 'Same#pass1',
        newPassword: 'Same#pass1',
      }),
    ).rejects.toMatchObject({ code: 'PASSWORD_REUSED' });
    await expect(
      setup(null).service.change('u1', 's1', { currentPassword: 'x', newPassword: 'New#pass22' }),
    ).rejects.toMatchObject({ code: 'NO_PASSWORD' });
  });

  it('changes nothing when the current password is wrong', async () => {
    const { service, passwords, tx } = setup();
    passwords.confirm.mockRejectedValueOnce(new Error('PASSWORD_INCORRECT'));
    await expect(
      service.change('u1', 's1', { currentPassword: 'wrong', newPassword: 'New#pass22' }),
    ).rejects.toThrow('PASSWORD_INCORRECT');
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});
