import { Module } from '@nestjs/common';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CalendarAccess } from './calendar-access.service';
import { CalendarConnectionsService } from './calendar-connections.service';
import { CalendarHttp } from './calendar-http';
import { CalendarNotices } from './calendar-notices';
import { CalendarOAuthStateStore } from './calendar-oauth-state.store';
import { CalendarProviders } from './calendar-providers';
import { CalendarSyncService } from './calendar-sync.service';
import { GoogleCalendarClient } from './providers/google-calendar.client';
import { MicrosoftCalendarClient } from './providers/microsoft-calendar.client';

/**
 * Calendars: connecting Google Calendar and Outlook (the API) and writing sessions to them
 * (the worker). Needs CalendarQueueModule and RedisModule (both global). See README.md.
 */
@Module({
  imports: [NotificationsModule, EmailModule],
  providers: [
    CalendarHttp,
    GoogleCalendarClient,
    MicrosoftCalendarClient,
    CalendarProviders,
    CalendarNotices,
    CalendarAccess,
    CalendarOAuthStateStore,
    CalendarConnectionsService,
    CalendarSyncService,
    AuditLogService,
  ],
  exports: [CalendarConnectionsService, CalendarSyncService, CalendarProviders],
})
export class CalendarModule {}
