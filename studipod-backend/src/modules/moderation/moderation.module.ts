import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { AppealTokens } from './appeal-tokens';
import { ModerationCasesService } from './moderation-cases.service';
import { ModerationEmails } from './moderation-emails';

/**
 * Moderation: reports grouped into cases, messaging restrictions and the moderation emails.
 * Used by webapp Messages, Find partners and Account standing, and by admin Moderation.
 */
@Module({
  imports: [EmailModule],
  providers: [ModerationCasesService, ModerationEmails, AppealTokens],
  exports: [ModerationCasesService, ModerationEmails, AppealTokens],
})
export class ModerationModule {}
