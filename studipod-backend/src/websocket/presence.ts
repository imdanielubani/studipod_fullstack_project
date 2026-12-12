import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../shared/redis/redis.module';
import { ONLINE_TTL_SECONDS, onlineKey } from './events/realtime-events';

/**
 * Which candidates have a /chat socket open right now, kept in Valkey sets with a TTL that
 * the gateway refreshes. Messages shows it as "Online" to the people they talk to, unless
 * either person turned their online status off (see MessagePresenceService).
 */
@Injectable()
export class ChatPresence {
  private readonly logger = new Logger(ChatPresence.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async isOnline(userId: string): Promise<boolean> {
    try {
      return (await this.redis.scard(onlineKey(userId))) > 0;
    } catch (error: unknown) {
      this.logger.warn(`Presence could not be read: ${String(error)}`);
      return false;
    }
  }

  /** Who of `userIds` is online now (empty when Valkey can't be read). */
  async onlineOf(userIds: readonly string[]): Promise<Set<string>> {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return new Set();
    try {
      const pipeline = this.redis.pipeline();
      for (const id of ids) pipeline.scard(onlineKey(id));
      const results = (await pipeline.exec()) ?? [];
      return new Set(ids.filter((_, index) => Number(results[index]?.[1] ?? 0) > 0));
    } catch (error: unknown) {
      this.logger.warn(`Presence could not be read: ${String(error)}`);
      return new Set();
    }
  }

  /** Records a socket; true when it is this person's first one (they just came online). */
  async add(userId: string, socketId: string): Promise<boolean> {
    try {
      const results = await this.redis
        .multi()
        .sadd(onlineKey(userId), socketId)
        .scard(onlineKey(userId))
        .expire(onlineKey(userId), ONLINE_TTL_SECONDS)
        .exec();
      return Number(results?.[1]?.[1] ?? 0) === 1;
    } catch (error: unknown) {
      this.logger.warn(`Presence could not be updated: ${String(error)}`);
      return false;
    }
  }

  /** Forgets a socket; true when it was this person's last one (they just went offline). */
  async remove(userId: string, socketId: string): Promise<boolean> {
    try {
      const results = await this.redis
        .multi()
        .srem(onlineKey(userId), socketId)
        .scard(onlineKey(userId))
        .exec();
      return Number(results?.[0]?.[1] ?? 0) === 1 && Number(results?.[1]?.[1] ?? 0) === 0;
    } catch (error: unknown) {
      this.logger.warn(`Presence could not be updated: ${String(error)}`);
      return false;
    }
  }

  /** Keeps the sets of the people connected to this gateway alive. */
  async refresh(userIds: readonly string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.safely(async () => {
      const pipeline = this.redis.pipeline();
      for (const userId of new Set(userIds)) pipeline.expire(onlineKey(userId), ONLINE_TTL_SECONDS);
      await pipeline.exec();
    });
  }

  private async safely(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error: unknown) {
      this.logger.warn(`Presence could not be updated: ${String(error)}`);
    }
  }
}
