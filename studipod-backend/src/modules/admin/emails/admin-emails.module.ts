import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { EmailModule } from '../../email/email.module';
import { AdminModule } from '../admin.module';
import { AdminEmailBrandingService } from './admin-email-branding.service';
import { AdminEmailTemplatesService } from './admin-email-templates.service';
import { AdminEmailsController } from './admin-emails.controller';

/** Settings › Email templates in the admin dashboard. */
@Module({
  imports: [AuthenticationModule, AdminModule, EmailModule, CloudflareR2Module],
  controllers: [AdminEmailsController],
  providers: [AdminEmailTemplatesService, AdminEmailBrandingService],
})
export class AdminEmailsModule {}
