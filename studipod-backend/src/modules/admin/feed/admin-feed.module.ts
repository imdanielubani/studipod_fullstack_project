import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { EmailModule } from '../../email/email.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminBellModule } from '../bell/admin-bell.module';
import { AdminFeedAccessService } from './admin-feed-access.service';
import { AdminFeedActionsService } from './admin-feed-actions.service';
import { AdminFeedChallengesService } from './admin-feed-challenges.service';
import { AdminFeedCollectionsService } from './admin-feed-collections.service';
import { AdminFeedStoriesService } from './admin-feed-stories.service';
import { AdminFeedConfirmService } from './admin-feed-confirm.service';
import { AdminFeedController } from './admin-feed.controller';
import { AdminFeedItemsService } from './admin-feed-items.service';
import { AdminFeedListsService } from './admin-feed-lists.service';
import { AdminFeedMediaService } from './admin-feed-media.service';
import { AdminFeedPeopleService } from './admin-feed-people.service';
import { AdminFeedRecorder } from './admin-feed-recorder.service';

/**
 * Sidebar › Feed in the admin dashboard: posts, reels, comments, photos, profile collections,
 * posting access, activity.
 */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    AdminBellModule,
    CatalogueModule,
    EmailModule,
    CloudflareR2Module,
    NotificationsModule,
  ],
  controllers: [AdminFeedController],
  providers: [
    AdminFeedPeopleService,
    AdminFeedMediaService,
    AdminFeedListsService,
    AdminFeedItemsService,
    AdminFeedChallengesService,
    AdminFeedRecorder,
    AdminFeedActionsService,
    AdminFeedCollectionsService,
    AdminFeedStoriesService,
    AdminFeedAccessService,
    AdminFeedConfirmService,
  ],
})
export class AdminFeedModule {}
