import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { EmailModule } from '../../email/email.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminAnnouncementAudiences } from './admin-announcement-audiences.service';
import { AdminAnnouncementsService } from './admin-announcements.service';
import { AdminNotificationDeliveriesService } from './admin-notification-deliveries.service';
import { AdminNotificationTemplatesService } from './admin-notification-templates.service';
import { AdminNotificationsController } from './admin-notifications.controller';
import { AdminReminderRulesService } from './admin-reminder-rules.service';

/** Settings › Notifications in the admin dashboard. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    CatalogueModule,
    CloudflareR2Module,
    EmailModule,
    NotificationsModule,
  ],
  controllers: [AdminNotificationsController],
  providers: [
    AdminNotificationTemplatesService,
    AdminNotificationDeliveriesService,
    AdminReminderRulesService,
    AdminAnnouncementsService,
    AdminAnnouncementAudiences,
  ],
})
export class AdminNotificationsModule {}
