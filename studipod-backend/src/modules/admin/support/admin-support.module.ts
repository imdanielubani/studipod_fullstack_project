import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { SupportModule } from '../../support/support.module';
import { AdminModule } from '../admin.module';
import { AdminBellModule } from '../bell/admin-bell.module';
import { AdminSupportActions } from './admin-support-actions.service';
import { AdminSupportAgentsService } from './admin-support-agents.service';
import { AdminSupportController } from './admin-support.controller';
import { AdminSupportTicketsService } from './admin-support-tickets.service';

/** Sidebar › Support in the admin dashboard: tickets, replies, notes, assignment and agents. */
@Module({
  imports: [AuthenticationModule, AdminModule, CloudflareR2Module, SupportModule, AdminBellModule],
  controllers: [AdminSupportController],
  providers: [AdminSupportTicketsService, AdminSupportActions, AdminSupportAgentsService],
})
export class AdminSupportModule {}
