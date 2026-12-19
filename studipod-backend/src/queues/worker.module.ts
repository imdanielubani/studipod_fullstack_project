import { Module } from '@nestjs/common';
import { RootConfigModule } from '../config/root-config.module';
import { DatabaseModule } from '../database/database.module';
import { CandidateVerificationModule } from '../gateway/candidate-auth/candidate-verification.module';
import { VerificationRemindersService } from '../gateway/candidate-auth/verification-reminders.service';
import { CloudflareR2Module } from '../integrations/cloudflare-r2/cloudflare-r2.module';
import { CalendarModule } from '../modules/calendar/calendar.module';
import { DataExportModule } from '../modules/data-export/data-export.module';
import { EmailModule } from '../modules/email/email.module';
import { FeedStorySweeper } from '../modules/feed/feed-story-sweeper.service';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { RedisModule } from '../shared/redis/redis.module';
import { RealtimeModule } from '../websocket/realtime-publisher';
import { CalendarProcessor } from './processors/calendar.processor';
import { CalendarWorker } from './processors/calendar.worker';
import { FeedMediaProcessor } from './processors/feed-media.processor';
import { FeedMediaWorker } from './processors/feed-media.worker';
import { NotificationsProcessor } from './processors/notifications.processor';
import { NotificationsWorker } from './processors/notifications.worker';
import { CalendarQueueModule } from './producers/calendar.producer';
import { FeedMediaQueueModule } from './producers/feed-media.producer';
import { QueuesModule } from './producers/notifications.producer';

/**
 * The worker process (src/worker.main.ts): BullMQ processors in a Nest application context,
 * no HTTP. Sends push and email, plans reminders and runs the daily and hourly jobs (among
 * them the reminders to verify an email, which only the worker sends) and builds the
 * Download your data files, fast starts feed videos (the "feed-media" queue) and writes
 * sessions to connected calendars (the "calendar" queue).
 */
@Module({
  imports: [
    RootConfigModule,
    DatabaseModule,
    RedisModule,
    RealtimeModule,
    QueuesModule,
    FeedMediaQueueModule,
    CalendarQueueModule,
    NotificationsModule,
    EmailModule,
    CandidateVerificationModule,
    DataExportModule,
    CloudflareR2Module,
    CalendarModule,
  ],
  providers: [
    NotificationsProcessor,
    NotificationsWorker,
    VerificationRemindersService,
    FeedStorySweeper,
    FeedMediaProcessor,
    FeedMediaWorker,
    CalendarProcessor,
    CalendarWorker,
  ],
})
export class WorkerModule {}
