import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Redis } from 'ioredis';
import { redisConfig } from '../../config/redis.config';

/**
 * Logs connection loss once (not on every retry) and recovery, instead of
 * ioredis printing "Unhandled error event" for each reconnect attempt.
 */
export function attachConnectionLogging(client: Redis, logger = new Logger('Valkey')): void {
  let down = false;
  client.on('error', (error: Error) => {
    if (down) return;
    down = true;
    const code = 'code' in error && typeof error.code === 'string' ? error.code : error.name;
    logger.error(`Connection lost (${code}); retrying in the background`);
  });
  client.on('ready', () => {
    if (!down) return;
    down = false;
    logger.log('Connection restored');
  });
}

/** Injection token for the shared Valkey (Redis protocol) client. */
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [redisConfig.KEY],
      useFactory: (config: ConfigType<typeof redisConfig>): Redis => {
        const client = new Redis(config.url, {
          keyPrefix: config.keyPrefix,
          // Fail fast instead of queueing commands forever while Valkey is down.
          maxRetriesPerRequest: 2,
          enableOfflineQueue: true,
        });
        attachConnectionLogging(client);
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}
