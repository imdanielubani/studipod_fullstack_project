import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../shared/redis/redis.module';
import { CALENDAR_RULES, type CalendarProviderName } from './calendar.constants';
import { digest } from './oauth-pkce';

export type CalendarReturnTo = 'settings' | 'calendar';

/** A Connect in progress: who started it, in which browser, and the PKCE verifier. */
export interface CalendarOAuthState {
  readonly userId: string;
  readonly provider: CalendarProviderName;
  readonly verifier: string;
  /** SHA-256 of the value in the browser's HttpOnly cookie. */
  readonly binding: string;
  readonly returnTo: CalendarReturnTo;
}

/**
 * OAuth states in Valkey, by the SHA-256 of the state value: 10 minutes, and each one can be
 * taken once (GETDEL), so a callback can't be replayed.
 */
@Injectable()
export class CalendarOAuthStateStore {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async save(state: string, value: CalendarOAuthState): Promise<void> {
    await this.redis.set(this.key(state), JSON.stringify(value), 'PX', CALENDAR_RULES.stateTtlMs);
  }

  async take(state: string): Promise<CalendarOAuthState | null> {
    if (!state || state.length > 256) return null;
    const raw = await this.redis.getdel(this.key(state));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as CalendarOAuthState;
    } catch {
      return null;
    }
  }

  private key(state: string): string {
    return `calendar:oauth:${digest(state)}`;
  }
}
