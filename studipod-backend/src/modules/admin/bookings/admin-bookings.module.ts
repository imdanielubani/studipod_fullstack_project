import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { BookingsModule } from '../../bookings/bookings.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminBookingSessionsService } from './admin-booking-sessions.service';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsProblemsService } from './admin-bookings-problems.service';
import { AdminBookingsSettingsService } from './admin-bookings-settings.service';
import { AdminBookingsSummaryService } from './admin-bookings-summary.service';
import { AdminUserSessionsService } from './admin-user-sessions.service';

/** Sidebar › Bookings in the admin dashboard, and the Sessions tab on a user’s profile. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    CatalogueModule,
    BookingsModule,
    CloudflareR2Module,
    NotificationsModule,
  ],
  controllers: [AdminBookingsController],
  providers: [
    AdminBookingsSummaryService,
    AdminBookingSessionsService,
    AdminBookingsProblemsService,
    AdminBookingsSettingsService,
    AdminUserSessionsService,
  ],
  exports: [AdminBookingsSummaryService],
})
export class AdminBookingsModule {}
