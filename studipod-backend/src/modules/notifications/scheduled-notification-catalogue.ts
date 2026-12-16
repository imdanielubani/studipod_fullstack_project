import type { CatalogueEntry, TemplateCopy } from './notification-catalogue';

// Scheduled reminders and digests: finishing set-up, the exam countdown, the availability
// nudge, new people on your exam, new exams in the directory, the weekly summary, and the
// in-app answer to an exam request. Part of NOTIFICATION_CATALOGUE; kept here so the main
// catalogue stays readable. Type-only imports: no import cycle at runtime. Push words never
// carry anything private, so they are safe on a lock screen.

const both = (title: string, body: string, push?: TemplateCopy) => ({
  inApp: { title, body },
  push: push ?? { title, body },
});

const ONBOARDING_STEPS: ReadonlySet<string> = new Set([
  'welcome',
  'location',
  'profession',
  'exam',
  'exam-days',
  'subjects',
  'study-style',
  'visibility',
]);

export const SCHEDULED_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'account.finish-setup',
    group: 'reminders',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Finish setting up',
    sentWhen:
      'You signed up but haven’t finished setting up your profile: about 24 hours and 3 days after sign-up (Reminder rules › Getting started). Stops once you finish. No email until your address is verified.',
    emailTemplate: 'candidate.finish-setup',
    defaults: both(
      'Finish setting up StudiPod',
      'You’re a few steps from meeting study partners, {{firstName}}. Pick up where you left off.',
      {
        title: 'Finish setting up StudiPod',
        body: 'Pick up where you left off and start meeting study partners.',
      },
    ),
    fallbackBody: 'Pick up where you left off.',
  },
  {
    key: 'exam.countdown',
    group: 'reminders',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Exam countdown',
    sentWhen:
      '30 days and 7 days before the month of an exam you added (the 1st of that month), at the morning hour in Reminder rules › Getting started.',
    emailTemplate: 'candidate.exam-countdown',
    defaults: both(
      '{{days}} days until {{examMonth}}',
      '{{examName}} is in {{examMonth}}. Plan your study sessions with your partners now.',
    ),
    fallbackBody: 'Your exam is coming up. Plan your study sessions now.',
  },
  {
    key: 'exam.tomorrow',
    group: 'reminders',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Exam month starts tomorrow',
    sentWhen:
      'The day before the month of an exam you added starts (Reminder rules › Getting started). The exam-day good luck message is separate.',
    emailTemplate: null,
    defaults: both(
      'Your exam month starts tomorrow',
      '{{examName}} is this month. Keep going, {{firstName}}: you’re nearly there.',
      {
        title: 'Your exam month starts tomorrow',
        body: '{{examName}} is this month. Keep going: you’re nearly there.',
      },
    ),
    fallbackBody: 'Your exam is this month. Keep going.',
  },
  {
    key: 'exam.request-added',
    group: 'updates',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Exam request added',
    sentWhen:
      'An administrator adds the exam you asked for with “Request it”, or matches it to one already listed. The email is sent separately.',
    emailTemplate: null,
    defaults: both(
      '{{examName}} is on StudiPod',
      'We added {{examName}}, the exam you asked for. Find partners preparing for it.',
    ),
    fallbackBody: 'We added the exam you asked for.',
  },
  {
    key: 'exam.request-declined',
    group: 'updates',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Exam request not added',
    sentWhen:
      'An administrator decides not to add the exam you asked for with “Request it”. The email with the reason is sent separately.',
    emailTemplate: null,
    defaults: both(
      'About your exam request',
      'We couldn’t add {{examName}} for now. We emailed you the details.',
    ),
    fallbackBody: 'We reviewed the exam you asked for. We emailed you the details.',
  },
  {
    key: 'account.availability-nudge',
    group: 'reminders',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Add your study days',
    sentWhen:
      'You finished setting up but have no study days ahead in Availability: 2 days after finishing and once more after 7 days (Reminder rules › Getting started).',
    emailTemplate: 'candidate.availability-nudge',
    defaults: both(
      'Add your study days',
      'Partners find you by when you’re free. Add the days and times you can study.',
    ),
    fallbackBody: 'Add the days and times you can study.',
  },
  {
    key: 'partner.new-on-exam',
    group: 'updates',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'New people on your exam',
    sentWhen:
      'At most once a week, when new people Find partners can show you started preparing for one of your exams. Email is off unless an administrator turns it on (Reminder rules › Updates).',
    emailTemplate: 'candidate.new-people',
    defaults: both(
      'New people preparing for {{examName}}',
      '{{newPeople}} started preparing for {{examName}}. Say hello in Find partners.',
    ),
    fallbackBody: 'New people are preparing for your exam.',
  },
  {
    key: 'exam.new-in-directory',
    group: 'updates',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'New in the Exam directory',
    sentWhen:
      'Once a day, when administrators added exams for your home country. Push is off unless an administrator turns it on (Reminder rules › Updates). No email.',
    emailTemplate: null,
    defaults: both(
      'New in the Exam directory',
      'Just added for your country: {{newExams}}. See who’s preparing.',
    ),
    fallbackBody: 'New exams were added for your country.',
  },
  {
    key: 'account.weekly-summary',
    group: 'updates',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Weekly summary',
    sentWhen:
      'Monday morning in your time zone: sessions this week, new partners, unread conversations and days to your exam. Skipped when there is nothing new. Push is off unless an administrator turns it on (Reminder rules › Updates).',
    emailTemplate: 'candidate.weekly-summary',
    defaults: both('Your week on StudiPod', '{{weekSummary}}.'),
    fallbackBody: 'Open StudiPod to see your week.',
  },
];

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

/** The webapp path of a scheduled notice, or null when the key isn't one of them. */
export function scheduledHrefFor(
  key: string,
  data: Readonly<Record<string, unknown>>,
): string | null {
  const examId = str(data.examId);
  switch (key) {
    case 'account.finish-setup': {
      const step = str(data.step);
      return step && ONBOARDING_STEPS.has(step) ? `/onboarding/${step}` : '/onboarding';
    }
    case 'exam.countdown':
    case 'exam.tomorrow':
      return examId ? `/my-exams/${encodeURIComponent(examId)}` : '/my-exams';
    case 'exam.request-added':
      return '/my-exams';
    case 'exam.request-declined':
      return '/exams';
    case 'account.availability-nudge':
      return '/availability';
    case 'partner.new-on-exam':
      return '/partners';
    case 'exam.new-in-directory':
      return examId && data.count === '1' ? `/exams/${encodeURIComponent(examId)}` : '/exams';
    case 'account.weekly-summary':
      return '/home';
    default:
      return null;
  }
}
