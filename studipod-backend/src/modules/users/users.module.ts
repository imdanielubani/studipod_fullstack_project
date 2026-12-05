import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AdminModule } from '../admin/admin.module';
import { EmailModule } from '../email/email.module';
import { AccountEmails } from './account-emails';
import { AccountErasureService } from './account-erasure.service';
import { AccountReopenService } from './account-reopen.service';

/**
 * Candidate account lifecycle: account emails, reopening a closed account on log-in,
 * and erasing it 30 days after an approved deactivation.
 */
@Module({
  imports: [ScheduleModule.forRoot(), CloudflareR2Module, AdminModule, EmailModule],
  providers: [AccountErasureService, AccountEmails, AccountReopenService],
  exports: [AccountEmails, AccountReopenService],
})
export class UsersModule {}
