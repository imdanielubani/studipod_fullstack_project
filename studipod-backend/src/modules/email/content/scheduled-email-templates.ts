import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Scheduled reminders and digests by email: finishing set-up, the exam countdown, the
// availability nudge, new people on your exam and the weekly summary. Each can be turned
// off in admin Notifications › Templates › Email and by the person in Settings ›
// Notifications; the schedules are in Reminder rules. Sent by the worker.

const REMINDERS_REASON =
  'You are receiving this email because email is on for reminders in your StudiPod settings. You can change it in Settings › Notifications.';
const UPDATES_REASON =
  'You are receiving this email because email is on for updates in your StudiPod settings. You can change it in Settings › Notifications.';
const APP = 'https://app.studipod.com';

const examName = variable('examName', 'Exam name', 'Final FRCA');
const examMonth = variable('examMonth', 'Exam month', 'March 2027');

const finishSetup = accountEmail({
  key: 'candidate.finish-setup',
  name: 'Finish setting up',
  description:
    'Sent about 24 hours and 3 days after sign-up to candidates who haven’t finished setting up their profile (Notifications › Reminder rules › Getting started). Only to verified addresses.',
  group: 'Reminders',
  eyebrow: 'Getting started',
  subject: 'Finish setting up StudiPod, {{firstName}}',
  heading: 'You’re nearly there',
  body: 'You’re a few steps from meeting study partners preparing for the same exam as you.\n\nPick up where you left off: it only takes a few minutes.',
  buttonLabel: 'Finish setting up',
  sample: { link: `${APP}/onboarding/exam` },
  reason: REMINDERS_REASON,
});

const examCountdown = accountEmail({
  key: 'candidate.exam-countdown',
  name: 'Exam countdown',
  description:
    'Sent 30 days and 7 days before the month of an exam the candidate added (Notifications › Reminder rules › Getting started).',
  group: 'Reminders',
  eyebrow: 'Exam countdown',
  variables: [examName, examMonth, variable('days', 'Days', '30')],
  subject: '{{days}} days until {{examMonth}}',
  heading: '{{examName}} is in {{examMonth}}',
  body: 'Your exam month starts in {{days}} days. Now is a good time to plan your study sessions with your partners and focus on your weak areas.',
  buttonLabel: 'Open My exams',
  sample: { examName: 'Final FRCA', examMonth: 'March 2027', days: '30', link: `${APP}/my-exams` },
  reason: REMINDERS_REASON,
});

const availabilityNudge = accountEmail({
  key: 'candidate.availability-nudge',
  name: 'Add your study days',
  description:
    'Sent 2 days and 7 days after finishing set-up to candidates with no study days ahead in Availability (Notifications › Reminder rules › Getting started).',
  group: 'Reminders',
  eyebrow: 'Availability',
  subject: 'When are you free to study, {{firstName}}?',
  heading: 'Add your study days',
  body: 'Study partners find you by when you’re free. Add the days and times you can study, and Find partners will match you with people who are free then too.',
  buttonLabel: 'Add study days',
  sample: { link: `${APP}/availability` },
  reason: REMINDERS_REASON,
});

const newPeople = accountEmail({
  key: 'candidate.new-people',
  name: 'New people on your exam',
  description:
    'Sent at most once a week when new people started preparing for one of the candidate’s exams. Off unless turned on in Notifications › Reminder rules › Updates.',
  group: 'Updates',
  eyebrow: 'Find partners',
  variables: [examName, variable('newPeople', 'New people', '3 new people')],
  subject: '{{newPeople}} preparing for {{examName}}',
  heading: 'New people on your exam',
  body: '{{newPeople}} started preparing for {{examName}} this week. Say hello in Find partners and plan your first session together.',
  buttonLabel: 'Open Find partners',
  sample: { examName: 'Final FRCA', newPeople: '3 new people', link: `${APP}/partners` },
  reason: UPDATES_REASON,
});

const weeklySummary = accountEmail({
  key: 'candidate.weekly-summary',
  name: 'Weekly summary',
  description:
    'Sent on Monday morning in the candidate’s time zone, with sessions this week, new partners, unread conversations and days to their exam. Skipped when there is nothing new (Notifications › Reminder rules › Updates).',
  group: 'Updates',
  eyebrow: 'Your week',
  variables: [
    variable(
      'weekSummary',
      'Week summary',
      '2 sessions this week, 1 new partner and 41 days to Final FRCA',
    ),
  ],
  subject: 'Your week on StudiPod',
  heading: 'Here’s your week',
  body: '{{weekSummary}}.\n\nOpen StudiPod to see your sessions and catch up with your partners.',
  buttonLabel: 'Open StudiPod',
  sample: {
    weekSummary: '2 sessions this week, 1 new partner and 41 days to Final FRCA',
    link: `${APP}/home`,
  },
  reason: UPDATES_REASON,
});

export const SCHEDULED_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  finishSetup,
  examCountdown,
  availabilityNudge,
  newPeople,
  weeklySummary,
];
