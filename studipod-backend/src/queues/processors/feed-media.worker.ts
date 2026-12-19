import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { redisConfig } from '../../config/redis.config';
import { attachConnectionLogging } from '../../shared/redis/redis.module';
import { FEED_MEDIA_CONCURRENCY, FEED_MEDIA_QUEUE } from '../jobs/feed-media-jobs';
import { FeedMediaProcessor } from './feed-media.processor';

/** The BullMQ worker of the "feed-media" queue, one video at a time. Worker process only. */
@Injectable()
export class FeedMediaWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(FeedMediaWorker.name);
  private worker: Worker | null = null;
  private connection: Redis | null = null;

  constructor(
    private readonly processor: FeedMediaProcessor,
    @Inject(redisConfig.KEY) private readonly config: ConfigType<typeof redisConfig>,
  ) {}

  onApplicationBootstrap(): void {
    // Workers block on Valkey and must retry for ever (BullMQ needs maxRetriesPerRequest null).
    const connection = new Redis(this.config.url, { maxRetriesPerRequest: null });
    attachConnectionLogging(connection, this.logger);
    this.connection = connection;
    const worker = new Worker(FEED_MEDIA_QUEUE, (job) => this.processor.process(job), {
      connection,
      prefix: this.config.queuePrefix,
      concurrency: FEED_MEDIA_CONCURRENCY,
    });
    worker.on('failed', (job, error) => {
      this.logger.warn(
        `Job ${job?.name ?? '?'} (${job?.id ?? '?'}) failed, attempt ${job?.attemptsMade ?? 0}: ${error.message}`,
      );
    });
    worker.on('error', (error) => this.logger.error(`Worker error: ${error.message}`));
    this.worker = worker;
    this.logger.log(`Processing "${FEED_MEDIA_QUEUE}" jobs`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    this.worker = null;
    await this.connection?.quit().catch(() => undefined);
    this.connection = null;
  }
}
