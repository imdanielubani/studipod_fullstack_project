import { Module } from '@nestjs/common';
import { RootConfigModule } from '../config/root-config.module';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { RedisModule } from '../shared/redis/redis.module';
import { RealtimeModule } from '../websocket/realtime-publisher';
import { NotificationsProcessor } from './processors/notifications.processor';
import { NotificationsWorker } from './processors/notifications.worker';
import { QueuesModule } from './producers/notifications.producer';

/**
 * The worker process (src/worker.main.ts): BullMQ processors in a Nest application context,
 * no HTTP. Sends push and email, plans reminders and runs the daily jobs.
 */
@Module({
  imports: [
    RootConfigModule,
    DatabaseModule,
    RedisModule,
    RealtimeModule,
    QueuesModule,
    NotificationsModule,
  ],
  providers: [NotificationsProcessor, NotificationsWorker],
})
export class WorkerModule {}
