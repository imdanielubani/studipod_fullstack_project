import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Notification emails to candidates: messages, sessions and reminders. Each can be turned
// off in admin Notifications › Templates › Email, and each person chooses email per group
// in Settings › Notifications. Sent by the worker.

const SETTINGS_REASON =
  'You are receiving this email because email is on for this kind of notice in your StudiPod settings. You can change it in Settings › Notifications.';
const SESSIONS_LINK = 'https://app.studipod.com/sessions';

const partnerName = variable('partnerName', 'Partner name', 'Daniel Ubani');
const sessionTitle = variable('sessionTitle', 'Session title', 'Pharmacology practice');
const sessionTime = variable('sessionTime', 'Session time', 'Tue 14 Sep, 6:00 PM (Europe/London)');
const sessionLength = variable('sessionLength', 'Session length', '60 minutes');
const SESSION_SAMPLE = {
  partnerName: 'Daniel Ubani',
  sessionTitle: 'Pharmacology practice',
  sessionTime: 'Tue 14 Sep, 6:00 PM (Europe/London)',
  sessionLength: '60 minutes',
  link: SESSIONS_LINK,
};

const sessionEmail = (definition: {
  key: string;
  name: string;
  description: string;
  subject: string;
  heading: string;
  body: string;
  group?: TemplateDefinition['group'];
}): TemplateDefinition =>
  accountEmail({
    ...definition,
    group: definition.group ?? 'Messages and sessions',
    eyebrow: definition.group === 'Reminders' ? 'Reminder' : 'Sessions',
    variables: [partnerName, sessionTitle, sessionTime, sessionLength],
    buttonLabel: 'Open Sessions',
    sample: SESSION_SAMPLE,
    reason: SETTINGS_REASON,
  });

const newMessage = accountEmail({
  key: 'candidate.new-message',
  name: 'New message',
  description:
    'Sent when a message is still unread 15 minutes after it arrived, once per conversation until it is read. Never for muted conversations.',
  group: 'Messages and sessions',
  eyebrow: 'Messages',
  variables: [partnerName, variable('count', 'Unread messages', '3')],
  subject: '{{partnerName}} sent you a message on StudiPod',
  heading: 'You have a new message',
  body: '{{partnerName}} sent you a message ({{count}} unread). Open StudiPod to read it and reply.',
  buttonLabel: 'Read the message',
  sample: { partnerName: 'Daniel Ubani', count: '3', link: 'https://app.studipod.com/messages' },
  reason: SETTINGS_REASON,
});

const sessionRequest = sessionEmail({
  key: 'candidate.session-request',
  name: 'New session request',
  description: 'Sent when a partner asks the candidate to study together.',
  subject: '{{partnerName}} asked you to study together',
  heading: 'New session request',
  body: '{{partnerName}} asked you to study {{sessionTitle}} on {{sessionTime}} ({{sessionLength}}).\n\nOpen Sessions to accept, decline or suggest another time.',
});

const sessionBooked = sessionEmail({
  key: 'candidate.session-booked',
  name: 'Session booked',
  description: 'Sent when someone accepts the candidate’s session request.',
  subject: 'Your session is booked: {{sessionTitle}}',
  heading: 'Your session is booked',
  body: '{{partnerName}} accepted {{sessionTitle}} on {{sessionTime}} ({{sessionLength}}). We’ll remind you before it starts.',
});

const sessionMoved = sessionEmail({
  key: 'candidate.session-moved',
  name: 'Session moved',
  description:
    'Sent when someone suggests a new time for a session, or accepts the time the candidate suggested.',
  subject: 'New time for {{sessionTitle}}',
  heading: 'The session time changed',
  body: '{{sessionTitle}} with {{partnerName}} has a new time: {{sessionTime}}.\n\nOpen Sessions to see the details or answer a suggestion.',
});

const sessionCancelled = sessionEmail({
  key: 'candidate.session-cancelled',
  name: 'Session cancelled',
  description: 'Sent when a session the candidate was booked into is cancelled.',
  subject: '{{sessionTitle}} was cancelled',
  heading: 'Your session was cancelled',
  body: '{{sessionTitle}} on {{sessionTime}} was cancelled. You can book another time with your partners in Sessions.',
});

const sessionDeclined = sessionEmail({
  key: 'candidate.session-declined',
  name: 'Request declined',
  description:
    'Sent when someone declines the candidate’s session request or the time they suggested.',
  subject: '{{partnerName}} can’t make {{sessionTitle}}',
  heading: 'Your request was declined',
  body: '{{partnerName}} can’t make {{sessionTitle}} on {{sessionTime}}. Try another time or another partner.',
});

const sessionReminder = sessionEmail({
  key: 'candidate.session-reminder',
  name: 'Session reminder',
  description: 'Sent before a booked session, at the times set in Notifications › Reminder rules.',
  group: 'Reminders',
  subject: 'Reminder: {{sessionTitle}} on {{sessionTime}}',
  heading: 'Your session is coming up',
  body: '{{sessionTitle}} with {{partnerName}} starts {{sessionTime}} and lasts {{sessionLength}}. Join from Sessions when the room opens.',
});

const sessionMissed = sessionEmail({
  key: 'candidate.session-missed',
  name: 'Missed session',
  description: 'Sent when a partner marks that the candidate didn’t join a session.',
  group: 'Reminders',
  subject: 'You missed {{sessionTitle}}',
  heading: 'We missed you in your session',
  body: '{{partnerName}} marked that you didn’t join {{sessionTitle}} on {{sessionTime}}. Missed sessions count against reliability.\n\nIf you did join, you can dispute it in Sessions › History.',
});

const comeBack = accountEmail({
  key: 'candidate.come-back',
  name: 'Come back',
  description:
    'Sent when a candidate hasn’t used StudiPod for a while (Notifications › Reminder rules › Inactivity). Off unless turned on.',
  group: 'Reminders',
  eyebrow: 'We miss you',
  subject: 'Your study partners are waiting',
  heading: 'Ready to study again?',
  body: 'It’s been a while since you studied on StudiPod. Your partners are still here, and a short session can help you get back on track.',
  buttonLabel: 'Open StudiPod',
  sample: { link: 'https://app.studipod.com/home' },
  reason: SETTINGS_REASON,
});

const examDay = accountEmail({
  key: 'candidate.exam-day',
  name: 'Exam day',
  description:
    'Sent on the morning of an exam day the candidate added to their profile (Notifications › Reminder rules › Inactivity). Off unless turned on.',
  group: 'Reminders',
  eyebrow: 'Exam day',
  subject: 'Good luck today, {{firstName}}',
  heading: 'Good luck today',
  body: 'Today is one of your exam days. Take a breath, trust your preparation and do your best. Everyone at StudiPod is cheering you on.',
  sample: {},
  reason: SETTINGS_REASON,
});

const PARTNERS_LINK = 'https://app.studipod.com/partners';

const partnerRequest = accountEmail({
  key: 'candidate.partner-request',
  name: 'Partner request',
  description:
    'Sent when someone asks the candidate to be their study partner. Never between people who blocked each other.',
  group: 'Partners',
  eyebrow: 'Find partners',
  variables: [partnerName],
  subject: '{{partnerName}} wants to be your study partner',
  heading: 'New partner request',
  body: '{{partnerName}} wants to be your study partner on StudiPod.\n\nOpen Find partners › Requests to see their profile and accept or decline. Requests expire after 7 days, and declining is private.',
  buttonLabel: 'See the request',
  sample: { partnerName: 'Daniel Ubani', link: `${PARTNERS_LINK}?tab=requests` },
  reason: SETTINGS_REASON,
});

const partnerAccepted = accountEmail({
  key: 'candidate.partner-accepted',
  name: 'Partner request accepted',
  description: 'Sent when someone accepts the candidate’s partner request.',
  group: 'Partners',
  eyebrow: 'Find partners',
  variables: [partnerName],
  subject: '{{partnerName}} accepted your partner request',
  heading: 'You have a new study partner',
  body: '{{partnerName}} accepted your partner request. You can now message them and book study sessions together.',
  buttonLabel: 'Open My partners',
  sample: { partnerName: 'Daniel Ubani', link: `${PARTNERS_LINK}?tab=partners` },
  reason: SETTINGS_REASON,
});

const announcement = accountEmail({
  key: 'candidate.announcement',
  name: 'Announcement',
  description:
    'Sent when an administrator sends an announcement with email (Notifications › Announcements). The title and message come from the announcement.',
  group: 'Announcements',
  eyebrow: 'News from StudiPod',
  variables: [
    variable('announcementTitle', 'Announcement title', 'New: study groups'),
    variable(
      'announcementBody',
      'Announcement message',
      'Create a study group for your exam and invite your partners.',
    ),
  ],
  subject: '{{announcementTitle}}',
  heading: '{{announcementTitle}}',
  body: '{{announcementBody}}',
  buttonLabel: 'Open StudiPod',
  sample: {
    announcementTitle: 'New: study groups',
    announcementBody: 'Create a study group for your exam and invite your partners.',
    link: 'https://app.studipod.com/notifications',
  },
  reason:
    'You are receiving this email because email is on for news from StudiPod in your settings. You can change it in Settings › Notifications.',
});

export const NOTIFICATION_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  newMessage,
  sessionRequest,
  sessionBooked,
  sessionMoved,
  sessionCancelled,
  sessionDeclined,
  sessionReminder,
  sessionMissed,
  comeBack,
  examDay,
  partnerRequest,
  partnerAccepted,
  announcement,
];
