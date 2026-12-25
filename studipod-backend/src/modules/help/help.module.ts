import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AuthenticationModule } from '../authentication/authentication.module';
import { AdminHelpArticlesService } from './admin-help-articles.service';
import { AdminHelpController } from './admin-help.controller';
import { AdminHelpTopicsService } from './admin-help-topics.service';
import { HelpFeedbackService } from './help-feedback.service';
import { HelpSeedSync } from './help-seed.sync';
import { HelpController } from './help.controller';
import { HelpService } from './help.service';

/**
 * Help centre: what everyone reads in Help & support (`/help`) and Support › Help centre
 * (`/admin/help`), where topics and articles are edited and published.
 */
@Module({
  imports: [AuthenticationModule, AdminModule],
  controllers: [HelpController, AdminHelpController],
  providers: [
    HelpService,
    HelpFeedbackService,
    AdminHelpTopicsService,
    AdminHelpArticlesService,
    HelpSeedSync,
  ],
  exports: [HelpSeedSync, HelpFeedbackService],
})
export class HelpModule {}
