import type { CatalogueEntry } from './notification-catalogue';

// Help › Contact support: someone on the support team answered a candidate's ticket. Part
// of NOTIFICATION_CATALOGUE; kept here so the main catalogue stays readable. Type-only
// imports: no import cycle at runtime. The email (`candidate.support-reply`) is sent
// straight away by SupportNotices, with the reply in it.

export const SUPPORT_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'support.reply',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Support replied',
    sentWhen:
      'Someone on the support team replies to a ticket you sent from Help › Contact support. The reply is emailed to you too.',
    emailTemplate: null,
    defaults: {
      inApp: {
        title: 'Support replied to your ticket',
        body: 'Open your ticket to read the reply.',
      },
    },
    fallbackBody: 'Open your ticket to read the reply.',
  },
];

/** The ticket's page in Help › Contact support. */
export function supportHrefFor(
  key: string,
  data: Readonly<Record<string, unknown>>,
): string | null {
  if (key !== 'support.reply') return null;
  return typeof data.ticketId === 'string'
    ? `/help/contact/tickets/${data.ticketId}`
    : '/help/contact';
}
