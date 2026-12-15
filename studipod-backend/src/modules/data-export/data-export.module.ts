import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { EmailModule } from '../email/email.module';
import { DataExportBuilder } from './data-export-builder.service';

/**
 * Download your data: building the file (worker) and reading it back (API). The audit log
 * service is provided here so the worker doesn't load the rest of the admin module.
 */
@Module({
  imports: [CloudflareR2Module, EmailModule],
  providers: [DataExportBuilder, AuditLogService],
  exports: [DataExportBuilder],
})
export class DataExportModule {}
