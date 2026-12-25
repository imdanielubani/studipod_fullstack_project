import { accountEmail } from './candidate-templates';
import type { TemplateDefinition } from './template-definition';

// Settings › Connected accounts › Calendars: the email a candidate gets when StudiPod can no
// longer add their sessions to a connected Google Calendar.

const calendarSyncStopped = accountEmail({
  key: 'candidate.calendar-sync-stopped',
  name: 'Calendar sync stopped',
  description:
    'Sent when StudiPod can no longer add sessions to a connected Google Calendar, because access was removed or expired. Sent once each time it stops.',
  eyebrow: 'Calendar',
  subject: 'Your sessions are no longer going to Google Calendar',
  heading: 'Calendar sync stopped',
  body: 'StudiPod can no longer add your sessions to Google Calendar. Access was removed or has expired.\n\nReconnect it in Settings › Connected accounts and we’ll add your upcoming sessions again. Sessions already in your calendar stay as they are until then.',
  buttonLabel: 'Reconnect your calendar',
  sample: {
    link: 'https://app.studipod.com/settings/connected-accounts',
  },
  reason: 'You are receiving this email because you connected a calendar to StudiPod.',
});

export const CALENDAR_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [calendarSyncStopped];
