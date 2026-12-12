import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../shared/redis/redis.module';
import { ONLINE_TTL_SECONDS, onlineKey } from './events/realtime-events';

/**
 * Which candidates have a /chat socket open right now, kept in Valkey sets with a TTL that
 * the gateway refreshes. Used only to mark a message delivered when it is stored; never
 * shown to anyone.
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

  async add(userId: string, socketId: string): Promise<void> {
    await this.safely(async () => {
      await this.redis
        .multi()
        .sadd(onlineKey(userId), socketId)
        .expire(onlineKey(userId), ONLINE_TTL_SECONDS)
        .exec();
    });
  }

  async remove(userId: string, socketId: string): Promise<void> {
    await this.safely(async () => {
      await this.redis.srem(onlineKey(userId), socketId);
    });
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
