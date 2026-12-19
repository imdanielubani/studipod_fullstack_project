import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { redisConfig } from '../../config/redis.config';
import { attachConnectionLogging } from '../../shared/redis/redis.module';
import {
  EVENT_NOTICE_JOBS,
  NOTIFICATION_JOBS,
  NOTIFICATIONS_QUEUE,
  SCHEDULES,
  WORKER_CONCURRENCY,
} from '../jobs/notification-jobs';
import { NotificationsProcessor } from './notifications.processor';

const REPEATABLE = [
  { id: 'notifications-purge', name: NOTIFICATION_JOBS.purge, pattern: SCHEDULES.purge },
  { id: 'notifications-come-back', name: NOTIFICATION_JOBS.comeBack, pattern: SCHEDULES.comeBack },
  { id: 'notifications-exam-day', name: NOTIFICATION_JOBS.examDay, pattern: SCHEDULES.examDay },
  {
    id: 'candidate-verify-reminders',
    name: NOTIFICATION_JOBS.verifyReminders,
    pattern: SCHEDULES.verifyReminders,
  },
  {
    id: 'candidate-data-export-sweep',
    name: NOTIFICATION_JOBS.dataExportSweep,
    pattern: SCHEDULES.dataExportSweep,
  },
  {
    id: 'feed-story-sweep',
    name: NOTIFICATION_JOBS.storySweep,
    pattern: SCHEDULES.storySweep,
  },
  {
    id: 'notifications-announcement-sweep',
    name: NOTIFICATION_JOBS.announcementSweep,
    pattern: SCHEDULES.announcementSweep,
  },
  {
    id: 'notifications-request-expiry',
    name: EVENT_NOTICE_JOBS.requestExpirySweep,
    pattern: SCHEDULES.requestExpirySweep,
  },
  {
    id: 'notifications-scheduled-notices',
    name: NOTIFICATION_JOBS.scheduledNotices,
    pattern: SCHEDULES.scheduledNotices,
  },
  {
    id: 'notifications-exam-directory',
    name: NOTIFICATION_JOBS.examDirectory,
    pattern: SCHEDULES.examDirectory,
  },
] as const;

/**
 * The BullMQ worker of the "notifications" queue, and the repeatable jobs (daily purge,
 * come-back and exam-day; hourly verification reminders; scheduled announcements every 5
 * minutes) registered as job schedulers. Runs only in the worker process.
 */
@Injectable()
export class NotificationsWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationsWorker.name);
  private worker: Worker | null = null;
  private connection: Redis | null = null;

  constructor(
    private readonly processor: NotificationsProcessor,
    @Inject(redisConfig.KEY) private readonly config: ConfigType<typeof redisConfig>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Workers block on Valkey and must retry for ever (BullMQ needs maxRetriesPerRequest null).
    const connection = new Redis(this.config.url, { maxRetriesPerRequest: null });
    attachConnectionLogging(connection, this.logger);
    this.connection = connection;
    const worker = new Worker(NOTIFICATIONS_QUEUE, (job) => this.processor.process(job), {
      connection,
      prefix: this.config.queuePrefix,
      concurrency: WORKER_CONCURRENCY,
    });
    worker.on('failed', (job, error) => {
      this.logger.warn(
        `Job ${job?.name ?? '?'} (${job?.id ?? '?'}) failed, attempt ${job?.attemptsMade ?? 0}: ${error.message}`,
      );
    });
    worker.on('error', (error) => this.logger.error(`Worker error: ${error.message}`));
    this.worker = worker;
    await this.schedule(connection);
    this.logger.log(`Processing "${NOTIFICATIONS_QUEUE}" jobs`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    this.worker = null;
    await this.connection?.quit().catch(() => undefined);
    this.connection = null;
  }

  private async schedule(connection: Redis): Promise<void> {
    const queue = new Queue(NOTIFICATIONS_QUEUE, { connection, prefix: this.config.queuePrefix });
    try {
      for (const job of REPEATABLE) {
        await queue.upsertJobScheduler(
          job.id,
          { pattern: job.pattern, tz: 'UTC' },
          { name: job.name, data: {}, opts: { removeOnComplete: 10, removeOnFail: 50 } },
        );
      }
    } catch (error: unknown) {
      this.logger.error(`Repeatable jobs could not be scheduled: ${String(error)}`);
    } finally {
      await queue.close();
    }
  }
}
