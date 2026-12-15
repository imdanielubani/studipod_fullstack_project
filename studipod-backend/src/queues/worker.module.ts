import { Module } from '@nestjs/common';
import { RootConfigModule } from '../config/root-config.module';
import { DatabaseModule } from '../database/database.module';
import { CandidateVerificationModule } from '../gateway/candidate-auth/candidate-verification.module';
import { VerificationRemindersService } from '../gateway/candidate-auth/verification-reminders.service';
import { DataExportModule } from '../modules/data-export/data-export.module';
import { EmailModule } from '../modules/email/email.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { RedisModule } from '../shared/redis/redis.module';
import { RealtimeModule } from '../websocket/realtime-publisher';
import { NotificationsProcessor } from './processors/notifications.processor';
import { NotificationsWorker } from './processors/notifications.worker';
import { QueuesModule } from './producers/notifications.producer';

/**
 * The worker process (src/worker.main.ts): BullMQ processors in a Nest application context,
 * no HTTP. Sends push and email, plans reminders and runs the daily and hourly jobs (among
 * them the reminders to verify an email, which only the worker sends) and builds the
 * Download your data files.
 */
@Module({
  imports: [
    RootConfigModule,
    DatabaseModule,
    RedisModule,
    RealtimeModule,
    QueuesModule,
    NotificationsModule,
    EmailModule,
    CandidateVerificationModule,
    DataExportModule,
  ],
  providers: [NotificationsProcessor, NotificationsWorker, VerificationRemindersService],
})
export class WorkerModule {}
