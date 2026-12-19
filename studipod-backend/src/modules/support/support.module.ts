import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SupportNotices } from './support-notices.service';

/** Support tickets: the rules in support-tickets.ts and the notices candidates get. */
@Module({
  imports: [EmailModule, NotificationsModule],
  providers: [SupportNotices],
  exports: [SupportNotices],
})
export class SupportModule {}
