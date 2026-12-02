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

/**
 * Wrong-password counting and the 15-minute pause for candidates, in Valkey so every
 * replica sees them. Uses the same atomic script as administrators, with separate keys.
 * Keyed by email whether or not an account exists, so a pause reveals nothing.
 */
@Injectable()
export class CandidateLoginLockout {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /** Counts a password attempt before it is checked; refuses while paused. */
  async reserveAttempt(email: string): Promise<AttemptReservation> {
    const key = emailKey(email);
    const [allowed, attempt, lockedUntil] = (await this.redis.eval(
      RESERVE_SCRIPT,
      2,
      `candidate-auth:failures:${key}`,
      `candidate-auth:lock:${key}`,
      RULES.maxFailedLogIns,
      RULES.failureWindowMs,
      RULES.lockDurationMs,
      Date.now(),
    )) as [number, number, number];
    return allowed === 1
      ? { allowed: true, attempt }
      : { allowed: false, lockedUntil: new Date(lockedUntil) };
  }

  /** The reserved attempt failed: report what is left, pausing on the last one. */
  async registerFailure(email: string, attempt: number): Promise<FailureOutcome> {
    if (attempt < RULES.maxFailedLogIns) {
      return { locked: false, attemptsRemaining: RULES.maxFailedLogIns - attempt };
    }
    const key = emailKey(email);
    const lockedUntil = new Date(Date.now() + RULES.lockDurationMs);
    await this.redis
      .multi()
      .set(
        `candidate-auth:lock:${key}`,
        String(lockedUntil.getTime()),
        'PX',
        RULES.lockDurationMs,
        'NX',
      )
      .del(`candidate-auth:failures:${key}`)
      .exec();
    const stored = await this.redis.get(`candidate-auth:lock:${key}`);
    const until = stored ? Number.parseInt(stored, 10) : Number.NaN;
    return { locked: true, lockedUntil: Number.isFinite(until) ? new Date(until) : lockedUntil };
  }

  async clearFailures(email: string): Promise<void> {
    const key = emailKey(email);
    await this.redis.del(`candidate-auth:failures:${key}`, `candidate-auth:lock:${key}`);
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
