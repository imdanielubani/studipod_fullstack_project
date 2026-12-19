import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import {
  emailKey,
  RESERVE_SCRIPT,
  type AttemptReservation,
  type FailureOutcome,
} from '../../modules/authentication/admin/sign-in-lockout.service';
import { REDIS_CLIENT } from '../../shared/redis/redis.module';
import { CANDIDATE_AUTH_RULES as RULES } from './candidate-auth.constants';

const HOUR_MS = 60 * 60 * 1000;

interface LockoutKeys {
  readonly failures: string;
  readonly lock: string;
}

function passwordKeys(email: string): LockoutKeys {
  const key = emailKey(email);
  return { failures: `candidate-auth:failures:${key}`, lock: `candidate-auth:lock:${key}` };
}

function codeKeys(userId: string): LockoutKeys {
  return {
    failures: `candidate-auth:two-step-failures:${userId}`,
    lock: `candidate-auth:two-step-lock:${userId}`,
  };
}

/**
 * Wrong-password counting and the 15-minute pause for candidates, in Valkey so every
 * replica sees them. Uses the same atomic script as administrators, with separate keys.
 * Keyed by email whether or not an account exists, so a pause reveals nothing.
 */
@Injectable()
export class CandidateLoginLockout {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /** Counts a password attempt before it is checked; refuses while paused. */
  reserveAttempt(email: string): Promise<AttemptReservation> {
    return this.reserve(passwordKeys(email));
  }

  /** The reserved attempt failed: report what is left, pausing on the last one. */
  registerFailure(email: string, attempt: number): Promise<FailureOutcome> {
    return this.fail(passwordKeys(email), attempt);
  }

  async clearFailures(email: string): Promise<void> {
    const keys = passwordKeys(email);
    await this.redis.del(keys.failures, keys.lock);
  }

  /**
   * Two-step codes (authenticator or recovery) follow the same rule as passwords: 5 wrong
   * codes for an account pause every code check on it for 15 minutes, wherever they were
   * typed (logging in or Settings). Counted per account, as the account is already known.
   */
  reserveCodeAttempt(userId: string): Promise<AttemptReservation> {
    return this.reserve(codeKeys(userId));
  }

  registerCodeFailure(userId: string, attempt: number): Promise<FailureOutcome> {
    return this.fail(codeKeys(userId), attempt);
  }

  async clearCodeFailures(userId: string): Promise<void> {
    const keys = codeKeys(userId);
    await this.redis.del(keys.failures);
  }

  private async reserve(keys: LockoutKeys): Promise<AttemptReservation> {
    const [allowed, attempt, lockedUntil] = (await this.redis.eval(
      RESERVE_SCRIPT,
      2,
      keys.failures,
      keys.lock,
      RULES.maxFailedLogIns,
      RULES.failureWindowMs,
      RULES.lockDurationMs,
      Date.now(),
    )) as [number, number, number];
    return allowed === 1
      ? { allowed: true, attempt }
      : { allowed: false, lockedUntil: new Date(lockedUntil) };
  }

  private async fail(keys: LockoutKeys, attempt: number): Promise<FailureOutcome> {
    if (attempt < RULES.maxFailedLogIns) {
      return { locked: false, attemptsRemaining: RULES.maxFailedLogIns - attempt };
    }
    const lockedUntil = new Date(Date.now() + RULES.lockDurationMs);
    await this.redis
      .multi()
      .set(keys.lock, String(lockedUntil.getTime()), 'PX', RULES.lockDurationMs, 'NX')
      .del(keys.failures)
      .exec();
    const stored = await this.redis.get(keys.lock);
    const until = stored ? Number.parseInt(stored, 10) : Number.NaN;
    return { locked: true, lockedUntil: Number.isFinite(until) ? new Date(until) : lockedUntil };
  }

  /** Limits reset emails per address; true while under the hourly limit. */
  async allowResetEmail(email: string): Promise<boolean> {
    const key = `candidate-auth:reset-emails:${emailKey(email)}`;
    const [[, count]] = (await this.redis.multi().incr(key).pexpire(key, HOUR_MS, 'NX').exec()) as [
      [Error | null, number],
      [Error | null, number],
    ];
    return count <= RULES.maxResetEmailsPerHour;
  }
}
