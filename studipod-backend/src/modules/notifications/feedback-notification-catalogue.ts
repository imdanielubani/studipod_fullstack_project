import type { CatalogueEntry } from './notification-catalogue';

// "Rate your session": asks each person who took part in a completed session for feedback,
// 15 minutes after the end. Part of NOTIFICATION_CATALOGUE; kept here so the main catalogue
// stays readable. Type-only imports: no import cycle at runtime.

export const FEEDBACK_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'session.feedback',
    group: 'sessions',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Rate your session',
    sentWhen:
      '15 minutes after a session you took part in ends, once, unless you already gave feedback. Reminder rules › Session can turn it off.',
    emailTemplate: null,
    defaults: {
      inApp: { title: 'Rate your session', body: 'How was your session with {{partnerName}}?' },
      push: { title: 'Rate your session', body: 'How was your session with {{partnerName}}?' },
    },
    fallbackBody: 'Tell us how your session went.',
  },
];

/** The feedback screen of the session. */
export function feedbackHrefFor(
  key: string,
  data: Readonly<Record<string, unknown>>,
): string | null {
  if (key === 'session.feedback' && typeof data.sessionId === 'string') {
    return `/sessions/${data.sessionId}/feedback`;
  }
  return null;
}
