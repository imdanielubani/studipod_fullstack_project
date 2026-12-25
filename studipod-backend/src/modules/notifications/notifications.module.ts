import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { ChatPresence } from '../../websocket/presence';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { EmailModule } from '../email/email.module';
import { AnnouncementSender } from './announcement-sender.service';
import { PushNotificationsModule } from '../push-notifications/push-notifications.module';
import { NotificationContentService } from './notification-content.service';
import { NotificationDeliveryLog } from './notification-delivery-log';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { EventNotifications } from './event-notifications.service';
import { NotificationEvents } from './notification-events.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { NotificationSettingsStore } from './notification-settings.store';
import { NotificationsService } from './notifications.service';
import { ResourceFanout } from './resource-fanout.service';
import { DigestNoticesService } from './digest-notices.service';
import { GroupDigestService } from './group-digest.service';
import { ScheduledNoticeSender } from './scheduled-notice-sender';
import { ScheduledNoticesService } from './scheduled-notices.service';
import { SetupRemindersService } from './setup-reminders.service';

/**
 * Notifications: in-app records, preferences, the delivery log, the catalogue and the
 * events the rest of the API raises. Needs RealtimeModule and QueuesModule (both global).
 * See README.md.
 */
@Module({
  imports: [CloudflareR2Module, EmailModule, PushNotificationsModule],
  providers: [
    ChatPresence,
    NotificationSettingsStore,
    NotificationContentService,
    NotificationDeliveryLog,
    NotificationsService,
    NotificationPreferencesService,
    NotificationEvents,
    EventNotifications,
    NotificationDispatcher,
    GroupDigestService,
    AnnouncementSender,
    ResourceFanout,
    ScheduledNoticeSender,
    SetupRemindersService,
    DigestNoticesService,
    ScheduledNoticesService,
    // The worker audits scheduled announcements it starts.
    AuditLogService,
  ],
  exports: [
    AnnouncementSender,
    ResourceFanout,
    ScheduledNoticesService,
    NotificationSettingsStore,
    NotificationContentService,
    NotificationDeliveryLog,
    NotificationsService,
    NotificationPreferencesService,
    NotificationEvents,
    EventNotifications,
    NotificationDispatcher,
    GroupDigestService,
    PushNotificationsModule,
  ],
})
export class NotificationsModule {}
