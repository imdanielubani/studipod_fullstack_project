import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { EmailContentService } from './email-content.service';
import { EmailDeliveryRecorder } from './email-delivery-recorder';
import { EmailService } from './email.service';

@Module({
  imports: [CloudflareR2Module],
  providers: [EmailService, EmailContentService, EmailDeliveryRecorder],
  exports: [EmailService, EmailContentService],
})
export class EmailModule {}
