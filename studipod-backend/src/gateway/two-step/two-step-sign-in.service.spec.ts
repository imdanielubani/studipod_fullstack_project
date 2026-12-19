import type { Redis } from 'ioredis';
import type { PrismaService } from '../../database/prisma.service';
import type { TwoStepStore } from '../../modules/authentication/two-step/two-step.store';
import type { AccountReopenService } from '../../modules/users/account-reopen.service';
import type { CandidateSessionService } from '../candidate-auth/candidate-session.service';
import { TwoStepSignInService } from './two-step-sign-in.service';
import type { TwoStepService } from './two-step.service';

const CONTEXT = { ipAddress: '127.0.0.1', userAgent: 'jest' } as never;
const USER = { id: 'u1', email: 'amara.okafor@example.com', status: 'ACTIVE' };

/** Enough of Valkey for the challenge: hashes, HINCRBY and DEL. */
function memoryRedis() {
  const hashes = new Map<string, Record<string, string>>();
  const chain = {
    hset: (key: string, value: Record<string, string>) => {
      hashes.set(key, { ...value });
      return chain;
    },
    pexpire: () => chain,
    exec: () => Promise.resolve([]),
  };
  return {
    hashes,
    multi: () => chain,
    hgetall: (key: string) => Promise.resolve({ ...(hashes.get(key) ?? {}) }),
    hincrby: (key: string, field: string, by: number) => {
      const hash = hashes.get(key) ?? {};
      const next = Number(hash[field] ?? '0') + by;
      hashes.set(key, { ...hash, [field]: String(next) });
      return Promise.resolve(next);
    },
    del: (key: string) => Promise.resolve(hashes.delete(key) ? 1 : 0),
  };
}

function setup(enabled = true) {
  const redis = memoryRedis();
  const store = { isEnabled: jest.fn(() => Promise.resolve(enabled)) };
  const twoStep = {
    verify: jest.fn(() => Promise.resolve({ kind: 'code' })),
    recoveryCodeUsed: jest.fn(() => Promise.resolve()),
  };
  const sessions = {
    start: jest.fn((_user: unknown, _context: unknown, options: unknown) =>
      Promise.resolve({ view: {}, refreshToken: 'r', ...(options as object) }),
    ),
  };
  const reopen = {
    reopenIfClosed: jest.fn((user: unknown) => Promise.resolve({ user, reopened: false })),
  };
  const prisma = { user: { findUnique: jest.fn(() => Promise.resolve(USER)) } };
  const service = new TwoStepSignInService(
    prisma as unknown as PrismaService,
    store as unknown as TwoStepStore,
    twoStep as unknown as TwoStepService,
    sessions as unknown as CandidateSessionService,
    reopen as unknown as AccountReopenService,
    redis as unknown as Redis,
    { candidate: { refreshSecret: 'test-secret' } } as never,
  );
  return { service, redis, twoStep, sessions, reopen };
}

async function challengeToken(service: TwoStepSignInService, persistent = false): Promise<string> {
  const outcome = await service.finish(USER as never, CONTEXT, { persistent });
  if (outcome.kind !== 'two-step') throw new Error('expected a challenge');
  return outcome.challenge.challengeToken;
}

describe('TwoStepSignInService', () => {
  it('starts the session at once when two-step is off', async () => {
    const { service, sessions } = setup(false);
    const outcome = await service.finish(USER as never, CONTEXT, { persistent: true });
    expect(outcome.kind).toBe('session');
    expect(sessions.start).toHaveBeenCalledTimes(1);
  });

  it('answers a challenge, stored only as a digest, and starts nothing', async () => {
    const { service, redis, sessions, reopen } = setup();
    const token = await challengeToken(service);
    expect(token).toMatch(/^[\w-]{43}$/);
    expect([...redis.hashes.keys()][0]).not.toContain(token);
    expect(sessions.start).not.toHaveBeenCalled();
    expect(reopen.reopenIfClosed).not.toHaveBeenCalled();
  });

  it('refuses a suspended or blocked account before any code', async () => {
    const { service } = setup();
    await expect(
      service.finish({ ...USER, status: 'BLOCKED' } as never, CONTEXT, { persistent: true }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_BLOCKED' });
  });

  it('a right code starts the session with the log-in choice, once', async () => {
    const { service, sessions } = setup();
    const token = await challengeToken(service, false);
    await service.verify(token, { code: '123456' }, CONTEXT);
    expect(sessions.start).toHaveBeenCalledWith(USER, CONTEXT, {
      persistent: false,
      accountRestored: false,
    });
    await expect(service.verify(token, { code: '123456' }, CONTEXT)).rejects.toMatchObject({
      code: 'TWO_STEP_CHALLENGE_INVALID',
    });
  });

  it('ends the challenge after 5 wrong codes', async () => {
    const { service, twoStep } = setup();
    const token = await challengeToken(service);
    twoStep.verify.mockRejectedValue(new Error('TWO_STEP_CODE_INCORRECT'));
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await expect(service.verify(token, { code: '000000' }, CONTEXT)).rejects.toThrow(
        'TWO_STEP_CODE_INCORRECT',
      );
    }
    twoStep.verify.mockResolvedValue({ kind: 'code' });
    await expect(service.verify(token, { code: '123456' }, CONTEXT)).rejects.toMatchObject({
      code: 'TWO_STEP_CHALLENGE_INVALID',
    });
  });

  it('a recovery code emails the candidate how many are left', async () => {
    const { service, twoStep } = setup();
    twoStep.verify.mockResolvedValue({ kind: 'recovery-code', codesLeft: 9 } as never);
    const token = await challengeToken(service);
    await service.verify(token, { recoveryCode: 'abcde-23456' }, CONTEXT);
    expect(twoStep.recoveryCodeUsed).toHaveBeenCalledWith(USER, 9);
  });

  it('refuses unknown tokens', async () => {
    const { service } = setup();
    await expect(service.verify('nope', { code: '123456' }, CONTEXT)).rejects.toMatchObject({
      code: 'TWO_STEP_CHALLENGE_INVALID',
    });
  });
});
