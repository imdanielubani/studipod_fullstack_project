import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { MatchingModule } from '../../matching/matching.module';
import { SubscriptionsModule } from '../../subscriptions/subscriptions.module';
import { AdminModule } from '../admin.module';
import { AdminMatchingActivityService } from './admin-matching-activity.service';
import { AdminMatchingRequestsService } from './admin-matching-requests.service';
import { AdminMatchingSettingsService } from './admin-matching-settings.service';
import { AdminMatchingController } from './admin-matching.controller';
import { AdminUserMatchingService } from './admin-user-matching.service';

/** Sidebar › Matching in the admin dashboard, and the Matching tab on a user’s profile. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    CatalogueModule,
    MatchingModule,
    SubscriptionsModule,
  ],
  controllers: [AdminMatchingController],
  providers: [
    AdminMatchingSettingsService,
    AdminMatchingActivityService,
    AdminMatchingRequestsService,
    AdminUserMatchingService,
  ],
})
export class AdminMatchingModule {}
