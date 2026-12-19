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
  CALENDAR_CONCURRENCY,
  CALENDAR_JOBS,
  CALENDAR_QUEUE,
  CALENDAR_SWEEP_SCHEDULE,
} from '../jobs/calendar-jobs';
import { CalendarProcessor } from './calendar.processor';

/** The BullMQ worker of the "calendar" queue and its hourly sweep. Worker process only. */
@Injectable()
export class CalendarWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CalendarWorker.name);
  private worker: Worker | null = null;
  private connection: Redis | null = null;

  constructor(
    private readonly processor: CalendarProcessor,
    @Inject(redisConfig.KEY) private readonly config: ConfigType<typeof redisConfig>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Workers block on Valkey and must retry for ever (BullMQ needs maxRetriesPerRequest null).
    const connection = new Redis(this.config.url, { maxRetriesPerRequest: null });
    attachConnectionLogging(connection, this.logger);
    this.connection = connection;
    const worker = new Worker(CALENDAR_QUEUE, (job) => this.processor.process(job), {
      connection,
      prefix: this.config.queuePrefix,
      concurrency: CALENDAR_CONCURRENCY,
    });
    worker.on('failed', (job, error) => {
      this.logger.warn(
        `Job ${job?.name ?? '?'} (${job?.id ?? '?'}) failed, attempt ${job?.attemptsMade ?? 0}: ${error.message}`,
      );
    });
    worker.on('error', (error) => this.logger.error(`Worker error: ${error.message}`));
    this.worker = worker;
    await this.schedule(connection);
    this.logger.log(`Processing "${CALENDAR_QUEUE}" jobs`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    this.worker = null;
    await this.connection?.quit().catch(() => undefined);
    this.connection = null;
  }

  private async schedule(connection: Redis): Promise<void> {
    const queue = new Queue(CALENDAR_QUEUE, { connection, prefix: this.config.queuePrefix });
    try {
      await queue.upsertJobScheduler(
        'calendar-sweep',
        { pattern: CALENDAR_SWEEP_SCHEDULE, tz: 'UTC' },
        { name: CALENDAR_JOBS.sweep, data: {}, opts: { removeOnComplete: 10, removeOnFail: 50 } },
      );
    } catch (error: unknown) {
      this.logger.error(`The calendar sweep could not be scheduled: ${String(error)}`);
    } finally {
      await queue.close();
    }
  }
}
