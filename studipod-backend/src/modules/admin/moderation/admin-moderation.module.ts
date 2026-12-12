import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { EmailModule } from '../../email/email.module';
import { ModerationModule } from '../../moderation/moderation.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminModerationAccessService } from './admin-moderation-access.service';
import { AdminModerationActionsService } from './admin-moderation-actions.service';
import { AdminModerationBlocksService } from './admin-moderation-blocks.service';
import { AdminModerationChallengesService } from './admin-moderation-challenges.service';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationEffectsService } from './admin-moderation-effects.service';
import { AdminModerationHistoryService } from './admin-moderation-history.service';
import { AdminModerationQueueService } from './admin-moderation-queue.service';

/** Sidebar › Moderation in the admin dashboard, and the Moderation tab on a user’s profile. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    EmailModule,
    ModerationModule,
    CloudflareR2Module,
    NotificationsModule,
  ],
  controllers: [AdminModerationController],
  providers: [
    AdminModerationQueueService,
    AdminModerationChallengesService,
    AdminModerationEffectsService,
    AdminModerationAccessService,
    AdminModerationActionsService,
    AdminModerationBlocksService,
    AdminModerationHistoryService,
  ],
  exports: [AdminModerationQueueService],
})
export class AdminModerationModule {}
