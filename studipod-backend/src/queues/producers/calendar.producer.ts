import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { redisConfig } from '../../config/redis.config';
import { attachConnectionLogging } from '../../shared/redis/redis.module';
import {
  CALENDAR_JOB_OPTIONS,
  CALENDAR_JOBS,
  CALENDAR_QUEUE,
  type BackfillJob,
  type SyncSessionJob,
} from '../jobs/calendar-jobs';
import type { JobQueue } from './notifications.producer';

export const CALENDAR_JOB_QUEUE = Symbol('CALENDAR_JOB_QUEUE');

/** How long to wait for Valkey before giving up on an enqueue. */
const ENQUEUE_TIMEOUT_MS = 3000;

/**
 * Puts calendar work on the "calendar" queue for the worker. Never fails the caller: a sync
 * that could not be queued is caught up by the next change to the session.
 */
@Injectable()
export class CalendarProducer {
  private readonly logger = new Logger(CalendarProducer.name);

  constructor(@Inject(CALENDAR_JOB_QUEUE) private readonly queue: JobQueue) {}

  /** A session changed (booked, moved, cancelled, left, deleted). */
  sessionChanged(sessionId: string): Promise<boolean> {
    return this.add(CALENDAR_JOBS.syncSession, { sessionId } satisfies SyncSessionJob);
  }

  /** A calendar was connected: add the person's upcoming sessions. */
  backfill(connectionId: string): Promise<boolean> {
    return this.add(CALENDAR_JOBS.backfill, { connectionId } satisfies BackfillJob);
  }

  private async add(name: string, data: unknown): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.queue.add(name, data, CALENDAR_JOB_OPTIONS),
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), ENQUEUE_TIMEOUT_MS);
        }),
      ]);
      return true;
    } catch (error: unknown) {
      this.logger.error(`Calendar job "${name}" could not be queued: ${String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** A BullMQ queue whose connection fails fast while Valkey is down (no offline queue). */
export function createCalendarQueue(config: ConfigType<typeof redisConfig>): JobQueue {
  const connection = new Redis(config.url, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  attachConnectionLogging(connection);
  const queue = new Queue(CALENDAR_QUEUE, { connection, prefix: config.queuePrefix });
  queue.on('error', () => undefined);
  return {
    add: (name, data, options) => queue.add(name, data, options),
    remove: (jobId) => queue.remove(jobId),
    close: async () => {
      await queue.close();
      await connection.quit().catch(() => undefined);
    },
  };
}

/** Provides CalendarProducer to the API and the worker. */
@Global()
@Module({
  providers: [
    { provide: CALENDAR_JOB_QUEUE, inject: [redisConfig.KEY], useFactory: createCalendarQueue },
    CalendarProducer,
  ],
  exports: [CalendarProducer],
})
export class CalendarQueueModule implements OnApplicationShutdown {
  constructor(@Inject(CALENDAR_JOB_QUEUE) private readonly queue: JobQueue) {}

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
