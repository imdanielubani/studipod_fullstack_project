import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../../shared/redis/redis.module';
import { ADMIN_AUTH_RULES } from './admin-auth.constants';

export type AttemptReservation =
  | { readonly allowed: true; readonly attempt: number }
  | { readonly allowed: false; readonly lockedUntil: Date };

export type FailureOutcome =
  | { readonly locked: false; readonly attemptsRemaining: number }
  | { readonly locked: true; readonly lockedUntil: Date };

const HOUR_MS = 60 * 60 * 1000;

// Atomically: refuse while locked; otherwise count this attempt. Locks the
// email as soon as the count goes past the limit, so a burst of parallel
// requests gets at most `limit` password checks.
// Returns [allowed (1/0), attempt number, lock expiry in ms since epoch].
export const RESERVE_SCRIPT = `
local failuresKey = KEYS[1]
local lockKey = KEYS[2]
local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local lockMs = tonumber(ARGV[3])
local nowMs = tonumber(ARGV[4])

local lockedUntil = redis.call('GET', lockKey)
if lockedUntil then
  return { 0, 0, tonumber(lockedUntil) }
end
local attempt = redis.call('INCR', failuresKey)
redis.call('PEXPIRE', failuresKey, windowMs)
if attempt > limit then
  local expiry = nowMs + lockMs
  redis.call('SET', lockKey, tostring(expiry), 'PX', lockMs)
  redis.call('DEL', failuresKey)
  return { 0, attempt, expiry }
end
return { 1, attempt, 0 }
`;

export function emailKey(email: string): string {
  return createHash('sha256').update(email, 'utf8').digest('hex');
}

/**
 * Failed-sign-in counting, temporary locks and per-account limits, kept in
 * Valkey so every replica sees them. Keyed by email whether or not an account
 * exists, so locks cannot be used to discover which addresses are registered.
 */
@Injectable()
export class SignInLockoutService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async lockedUntil(email: string): Promise<Date | null> {
    const value = await this.redis.get(`admin-auth:lock:${emailKey(email)}`);
    const until = value ? Number.parseInt(value, 10) : Number.NaN;
    return Number.isFinite(until) && until > Date.now() ? new Date(until) : null;
  }

  /** Counts a password attempt before it is checked. */
  async reserveAttempt(email: string): Promise<AttemptReservation> {
    const key = emailKey(email);
    const [allowed, attempt, lockedUntil] = (await this.redis.eval(
      RESERVE_SCRIPT,
      2,
      `admin-auth:failures:${key}`,
      `admin-auth:lock:${key}`,
      ADMIN_AUTH_RULES.maxFailedSignIns,
      ADMIN_AUTH_RULES.failureWindowMs,
      ADMIN_AUTH_RULES.lockDurationMs,
      Date.now(),
    )) as [number, number, number];
    return allowed === 1
      ? { allowed: true, attempt }
      : { allowed: false, lockedUntil: new Date(lockedUntil) };
  }

  /** The reserved attempt failed: report what is left, locking on the last one. */
  async registerFailure(email: string, attempt: number): Promise<FailureOutcome> {
    if (attempt < ADMIN_AUTH_RULES.maxFailedSignIns) {
      return { locked: false, attemptsRemaining: ADMIN_AUTH_RULES.maxFailedSignIns - attempt };
    }
    const key = emailKey(email);
    const lockedUntil = new Date(Date.now() + ADMIN_AUTH_RULES.lockDurationMs);
    await this.redis
      .multi()
      .set(
        `admin-auth:lock:${key}`,
        String(lockedUntil.getTime()),
        'PX',
        ADMIN_AUTH_RULES.lockDurationMs,
        'NX',
      )
      .del(`admin-auth:failures:${key}`)
      .exec();
    return { locked: true, lockedUntil: (await this.lockedUntil(email)) ?? lockedUntil };
  }

  /** Locks sign-in now, for example after too many wrong confirmation codes. */
  async lockNow(email: string): Promise<Date> {
    const key = emailKey(email);
    const lockedUntil = new Date(Date.now() + ADMIN_AUTH_RULES.lockDurationMs);
    await this.redis.set(
      `admin-auth:lock:${key}`,
      String(lockedUntil.getTime()),
      'PX',
      ADMIN_AUTH_RULES.lockDurationMs,
      'NX',
    );
    return (await this.lockedUntil(email)) ?? lockedUntil;
  }

  async clearFailures(email: string): Promise<void> {
    const key = emailKey(email);
    await this.redis.del(`admin-auth:failures:${key}`, `admin-auth:lock:${key}`);
  }

  /** True while the account is under its hourly limit of new sign-in challenges. */
  allowChallenge(administratorId: string): Promise<boolean> {
    return this.underHourlyLimit(
      `admin-auth:challenges:${administratorId}`,
      ADMIN_AUTH_RULES.maxChallengesPerHour,
    );
  }

  /** Limits password-reset emails per address; true while under the hourly limit. */
  allowResetEmail(email: string): Promise<boolean> {
    return this.underHourlyLimit(
      `admin-auth:reset-emails:${emailKey(email)}`,
      ADMIN_AUTH_RULES.maxResetEmailsPerHour,
    );
  }

  /** True the first time per hour for an account, so lock alerts do not flood inboxes. */
  async claimLockAlert(email: string): Promise<boolean> {
    const result = await this.redis.set(
      `admin-auth:lock-alert:${emailKey(email)}`,
      '1',
      'PX',
      HOUR_MS,
      'NX',
    );
    return result === 'OK';
  }

  /** True once per key within the window; used for the refresh-token grace window. */
  async claimOnce(key: string, windowMs: number): Promise<boolean> {
    return (await this.redis.set(`admin-auth:once:${key}`, '1', 'PX', windowMs, 'NX')) === 'OK';
  }

  private async underHourlyLimit(key: string, limit: number): Promise<boolean> {
    const [[, count]] = (await this.redis.multi().incr(key).pexpire(key, HOUR_MS, 'NX').exec()) as [
      [Error | null, number],
      [Error | null, number],
    ];
    return count <= limit;
  }
}
