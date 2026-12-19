import type { CatalogueEntry } from './notification-catalogue';

// Settings › Connected accounts › Calendars: StudiPod could no longer add sessions to a
// connected Google Calendar or Outlook (access was removed or expired). Part of
// NOTIFICATION_CATALOGUE; kept here so the main catalogue stays readable. Type-only imports:
// no import cycle at runtime. The email (`candidate.calendar-sync-stopped`) is sent straight
// away by CalendarNotices.

export const CALENDAR_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'calendar.sync-stopped',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Calendar sync stopped',
    sentWhen:
      'StudiPod can no longer add your sessions to a connected Google Calendar or Outlook, because access was removed or expired. Sent once each time it stops; emailed too.',
    emailTemplate: null,
    defaults: {
      inApp: {
        title: 'Calendar sync stopped',
        body: 'Reconnect your calendar in Settings to keep your sessions in it.',
      },
    },
    fallbackBody: 'Reconnect your calendar in Settings to keep your sessions in it.',
  },
];

/** Settings › Connected accounts, where the calendar is reconnected. */
export function calendarHrefFor(key: string): string | null {
  return key === 'calendar.sync-stopped' ? '/settings/connected-accounts' : null;
}
