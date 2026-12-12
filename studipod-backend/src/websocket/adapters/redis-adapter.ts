import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import type { redisConfig } from '../../config/redis.config';
import { attachConnectionLogging } from '../../shared/redis/redis.module';

export interface AdapterClients {
  readonly pub: Redis;
  readonly sub: Redis;
  readonly adapter: ReturnType<typeof createAdapter>;
  close(): Promise<void>;
}

/**
 * The Socket.IO Valkey adapter: one client publishes, one subscribes. Both the gateway and
 * the API (which emits without listening) use it, so an event reaches every gateway
 * replica. Pub/sub channels start with REDIS_KEY_PREFIX, so environments sharing a Valkey
 * never see each other's events.
 */
export function createAdapterClients(
  config: ConfigType<typeof redisConfig>,
  name: string,
): AdapterClients {
  const logger = new Logger(`${name} Valkey`);
  // Publishing fails fast while Valkey is down; an event is a hint, so it is dropped.
  const pub = new Redis(config.url, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  // Subscriptions wait for the connection and are restored after a reconnect.
  const sub = new Redis(config.url, { maxRetriesPerRequest: null, enableOfflineQueue: true });
  attachConnectionLogging(pub, logger);
  attachConnectionLogging(sub, logger);
  const adapter = createAdapter(safePublisher(pub, logger), sub, {
    key: `${config.keyPrefix}socket.io`,
  });
  return {
    pub,
    sub,
    adapter,
    async close() {
      await Promise.allSettled([pub.quit(), sub.quit()]);
    },
  };
}

/**
 * The adapter doesn't wait for PUBLISH; a failed one would be an unhandled rejection.
 * This view of the client turns a failed publish into a logged, dropped event.
 */
function safePublisher(client: Redis, logger: Logger): Redis {
  return new Proxy(client, {
    get(target, property) {
      if (property === 'publish') {
        return (...args: Parameters<Redis['publish']>) =>
          target.publish(...args).catch((error: unknown) => {
            logger.warn(`A realtime event was dropped: ${String(error)}`);
            return 0;
          });
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function'
        ? (value as (...a: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}
