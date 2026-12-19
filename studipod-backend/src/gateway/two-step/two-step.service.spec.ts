import type { PrismaService } from '../../database/prisma.service';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import type { TwoStepStore } from '../../modules/authentication/two-step/two-step.store';
import type { AccountEmails } from '../../modules/users/account-emails';
import type { AccountPasswordCheck } from '../account/account-password-check';
import type { CandidateLoginLockout } from '../candidate-auth/candidate-login-lockout.service';
import { TwoStepService } from './two-step.service';

const USER = {
  id: 'u1',
  email: 'amara.okafor@example.com',
  firstName: 'Amara',
  passwordHash: 'hash',
};

/** The real 5-try rule, in memory. */
function memoryLockout() {
  let failures = 0;
  let lockedUntil: Date | null = null;
  return {
    reserveCodeAttempt: jest.fn(() => {
      if (lockedUntil) return Promise.resolve({ allowed: false, lockedUntil });
      failures += 1;
      return Promise.resolve({ allowed: true, attempt: failures });
    }),
    registerCodeFailure: jest.fn((_: string, attempt: number) => {
      if (attempt < 5) return Promise.resolve({ locked: false, attemptsRemaining: 5 - attempt });
      lockedUntil = new Date(Date.now() + 15 * 60_000);
      return Promise.resolve({ locked: true, lockedUntil });
    }),
    clearCodeFailures: jest.fn(() => {
      failures = 0;
      return Promise.resolve();
    }),
  };
}

function setup(overrides: Partial<Record<keyof TwoStepStore, jest.Mock>> = {}, user = USER) {
  const store = {
    isEnabled: jest.fn(() => Promise.resolve(true)),
    hasPendingSetup: jest.fn(() => Promise.resolve(true)),
    beginSetup: jest.fn(),
    confirmSetup: jest.fn(),
    checkCode: jest.fn(() => Promise.resolve(false)),
    useRecoveryCode: jest.fn(() => Promise.resolve(null)),
    regenerateCodes: jest.fn(() => Promise.resolve(['aaaaa-bbbbb'])),
    turnOff: jest.fn(() => Promise.resolve(true)),
    status: jest.fn(),
    ...overrides,
  };
  const lockout = memoryLockout();
  const passwordCheck = { confirm: jest.fn(() => Promise.resolve()) };
  const emails = {
    twoStepOn: jest.fn(),
    twoStepOff: jest.fn(),
    recoveryCodesRegenerated: jest.fn(),
    recoveryCodeUsed: jest.fn(),
  };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const prisma = { user: { findUnique: jest.fn(() => Promise.resolve(user)) } };
  const service = new TwoStepService(
    prisma as unknown as PrismaService,
    store as unknown as TwoStepStore,
    lockout as unknown as CandidateLoginLockout,
    passwordCheck as unknown as AccountPasswordCheck,
    emails as unknown as AccountEmails,
    audit as unknown as AuditLogService,
  );
  return { service, store, lockout, passwordCheck, emails, audit };
}

describe('TwoStepService.verify (the 5-try pause)', () => {
  it('counts wrong codes, then pauses every code check', async () => {
    const { service, store } = setup();
    for (let left = 4; left >= 1; left -= 1) {
      await expect(service.verify('u1', { code: '123456' })).rejects.toMatchObject({
        code: 'TWO_STEP_CODE_INCORRECT',
        meta: { attemptsRemaining: left },
      });
    }
    await expect(service.verify('u1', { code: '123456' })).rejects.toMatchObject({
      code: 'ACCOUNT_LOCKED',
    });
    // Paused: even a right code isn't checked.
    store.checkCode.mockResolvedValue(true);
    await expect(service.verify('u1', { code: '654321' })).rejects.toMatchObject({
      code: 'ACCOUNT_LOCKED',
    });
    expect(store.checkCode).toHaveBeenCalledTimes(5);
  });

  it('clears the count after a right code', async () => {
    const { service, store, lockout } = setup();
    await expect(service.verify('u1', { code: '123456' })).rejects.toBeDefined();
    store.checkCode.mockResolvedValueOnce(true);
    await expect(service.verify('u1', { code: '654321' })).resolves.toEqual({ kind: 'code' });
    expect(lockout.clearCodeFailures).toHaveBeenCalledWith('u1');
  });

  it('spends a recovery code and reports how many are left', async () => {
    const { service, store } = setup({ useRecoveryCode: jest.fn(() => Promise.resolve(8)) });
    await expect(service.verify('u1', { recoveryCode: 'abcde-23456' })).resolves.toEqual({
      kind: 'recovery-code',
      codesLeft: 8,
    });
    expect(store.checkCode).not.toHaveBeenCalled();
  });

  it('needs a code or a recovery code', async () => {
    const { service } = setup();
    await expect(service.verify('u1', {})).rejects.toMatchObject({
      code: 'TWO_STEP_CONFIRMATION_REQUIRED',
    });
  });
});

describe('TwoStepService settings', () => {
  it('refuses a new set-up while on (re-enrolling needs turning it off first)', async () => {
    const { service, store } = setup();
    await expect(service.startSetup('u1')).rejects.toMatchObject({
      code: 'TWO_STEP_ALREADY_ON',
    });
    expect(store.beginSetup).not.toHaveBeenCalled();
  });

  it('turns on with the first code, returns the codes once, emails and audits', async () => {
    const { service, emails, audit } = setup({
      isEnabled: jest.fn(() => Promise.resolve(false)),
      confirmSetup: jest.fn(() =>
        Promise.resolve({ ok: true, enabledAt: new Date(), recoveryCodes: ['aaaaa-bbbbb'] }),
      ),
    });
    const view = await service.confirmSetup('u1', '123456');
    expect(view.recoveryCodes).toEqual(['aaaaa-bbbbb']);
    expect(emails.twoStepOn).toHaveBeenCalledTimes(1);
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'candidate.account.two_step_enabled' }),
    );
  });

  it('answers SETUP_EXPIRED without a set-up in progress', async () => {
    const { service, lockout } = setup({
      isEnabled: jest.fn(() => Promise.resolve(false)),
      hasPendingSetup: jest.fn(() => Promise.resolve(false)),
    });
    await expect(service.confirmSetup('u1', '123456')).rejects.toMatchObject({
      code: 'TWO_STEP_SETUP_EXPIRED',
    });
    expect(lockout.reserveCodeAttempt).not.toHaveBeenCalled();
  });

  it('turning off needs the password and a code, and deletes everything', async () => {
    const { service, store, passwordCheck, emails } = setup({
      checkCode: jest.fn(() => Promise.resolve(true)),
    });
    await expect(service.turnOff('u1', { password: 'pw' })).rejects.toMatchObject({
      code: 'TWO_STEP_CONFIRMATION_REQUIRED',
    });
    await expect(service.turnOff('u1', { password: 'pw', code: '123456' })).resolves.toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesLeft: 0,
    });
    expect(passwordCheck.confirm).toHaveBeenCalledWith(USER.email, 'hash', 'pw');
    expect(store.turnOff).toHaveBeenCalledWith('u1');
    expect(emails.twoStepOff).toHaveBeenCalledTimes(1);
  });

  it('an account without a password turns off with a code alone', async () => {
    const { service, passwordCheck } = setup(
      { checkCode: jest.fn(() => Promise.resolve(true)) },
      { ...USER, passwordHash: null as unknown as string },
    );
    await service.turnOff('u1', { code: '123456' });
    expect(passwordCheck.confirm).not.toHaveBeenCalled();
  });

  it('new recovery codes need a code or the password', async () => {
    const { service, store, passwordCheck, emails } = setup();
    await expect(service.regenerateCodes('u1', {})).rejects.toMatchObject({
      code: 'TWO_STEP_CONFIRMATION_REQUIRED',
      meta: { needs: 'code-or-password' },
    });
    await expect(service.regenerateCodes('u1', { password: 'pw' })).resolves.toMatchObject({
      recoveryCodes: ['aaaaa-bbbbb'],
    });
    expect(passwordCheck.confirm).toHaveBeenCalledTimes(1);
    expect(store.regenerateCodes).toHaveBeenCalledWith('u1');
    expect(emails.recoveryCodesRegenerated).toHaveBeenCalledTimes(1);
  });
});
