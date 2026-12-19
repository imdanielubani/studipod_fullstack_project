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
  FEED_MEDIA_JOB_OPTIONS,
  FEED_MEDIA_JOBS,
  FEED_MEDIA_QUEUE,
  fastStartJobId,
  removeReplacedJobId,
  type FastStartJob,
  type RemoveReplacedJob,
} from '../jobs/feed-media-jobs';
import type { JobQueue } from './notifications.producer';

export const FEED_MEDIA_JOB_QUEUE = Symbol('FEED_MEDIA_JOB_QUEUE');

/** How long to wait for Valkey before giving up on an enqueue. */
const ENQUEUE_TIMEOUT_MS = 3000;

/**
 * Puts feed video work on the "feed-media" queue for the worker. Enqueueing never fails the
 * caller: a video whose job could not be queued simply keeps its original layout.
 */
@Injectable()
export class FeedMediaProducer {
  private readonly logger = new Logger(FeedMediaProducer.name);

  constructor(@Inject(FEED_MEDIA_JOB_QUEUE) private readonly queue: JobQueue) {}

  /** Fast start a stored video now (one job per file). */
  fastStart(job: FastStartJob): Promise<boolean> {
    return this.add(FEED_MEDIA_JOBS.fastStart, job, {
      ...FEED_MEDIA_JOB_OPTIONS,
      jobId: fastStartJobId(job.fileKey),
    });
  }

  /** Delete the replaced copy after `delayMs` (once its links have expired). */
  removeReplaced(job: RemoveReplacedJob, delayMs: number): Promise<boolean> {
    return this.add(FEED_MEDIA_JOBS.removeReplaced, job, {
      ...FEED_MEDIA_JOB_OPTIONS,
      delay: delayMs,
      jobId: removeReplacedJobId(job),
    });
  }

  private async add(name: string, data: unknown, options: object): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.queue.add(name, data, options),
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), ENQUEUE_TIMEOUT_MS);
        }),
      ]);
      return true;
    } catch (error: unknown) {
      this.logger.error(`Feed media job "${name}" could not be queued: ${String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** A BullMQ queue whose connection fails fast while Valkey is down (no offline queue). */
export function createFeedMediaQueue(config: ConfigType<typeof redisConfig>): JobQueue {
  const connection = new Redis(config.url, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  attachConnectionLogging(connection);
  const queue = new Queue(FEED_MEDIA_QUEUE, { connection, prefix: config.queuePrefix });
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

/** Provides FeedMediaProducer to the API and the worker. */
@Global()
@Module({
  providers: [
    {
      provide: FEED_MEDIA_JOB_QUEUE,
      inject: [redisConfig.KEY],
      useFactory: createFeedMediaQueue,
    },
    FeedMediaProducer,
  ],
  exports: [FeedMediaProducer],
})
export class FeedMediaQueueModule implements OnApplicationShutdown {
  constructor(@Inject(FEED_MEDIA_JOB_QUEUE) private readonly queue: JobQueue) {}

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
