import type { EmailTemplateKey } from '../email/content/template-registry';
import {
  TEMPLATE_LIMITS,
  type NotificationChannel,
  type NotificationGroup,
  type TemplateChannel,
} from './notifications.constants';
import { EVENT_NOTIFICATIONS, eventHrefFor } from './event-notification-catalogue';
import { SCHEDULED_NOTIFICATIONS, scheduledHrefFor } from './scheduled-notification-catalogue';
import { FEEDBACK_NOTIFICATIONS, feedbackHrefFor } from './feedback-notification-catalogue';
import { FEED_NOTIFICATIONS, feedHrefFor } from './feed-notification-catalogue';
import { SUPPORT_NOTIFICATIONS, supportHrefFor } from './support-notification-catalogue';
import { CALENDAR_NOTIFICATIONS, calendarHrefFor } from './calendar-notification-catalogue';
import { RESOURCE_NOTIFICATIONS, resourceHrefFor } from './resource-notification-catalogue';
import { BILLING_NOTIFICATIONS, billingHrefFor } from './billing-notification-catalogue';

// Every notification StudiPod sends, with the default push and in-app words. Keys are used
// everywhere: the Notification rows, the delivery log, the admin Templates list and the
// worker. Only events that really happen in the code are listed.

export const NOTIFICATION_KEYS = [
  'message.received',
  'session.requested',
  'session.accepted',
  'session.declined',
  'session.moved',
  'session.cancelled',
  'session.reminder',
  'session.room-open',
  'session.missed',
  'moderation.notice',
  'moderation.report-reviewed',
  'moderation.appeal-answered',
  'account.come-back',
  'account.exam-day',
  'group.message',
  'group.invited',
  'group.suspended',
  'group.restored',
  'partner.request-received',
  'partner.request-accepted',
  'account.announcement',
  'group.removed',
  'group.made-moderator',
  'group.no-longer-moderator',
  'group.made-owner',
  'group.deleted',
  'group.member-joined',
  'group.mention',
  'session.partner-waiting',
  'partner.request-expiring',
  'message.reaction',
  'feed.like',
  'feed.comment',
  'feed.reply',
  'feed.comment-like',
  'account.finish-setup',
  'exam.countdown',
  'exam.tomorrow',
  'exam.request-added',
  'exam.request-declined',
  'account.availability-nudge',
  'partner.new-on-exam',
  'exam.new-in-directory',
  'account.weekly-summary',
  'session.feedback',
  'feed.removed',
  'feed.hidden',
  'feed.restored',
  'feed.comments-off',
  'feed.comments-on',
  'feed.describe-photo',
  'feed.report-reviewed',
  'feed.collection-removed',
  'feed.collection-renamed',
  'feed.collection-restored',
  'feed.posting-paused',
  'feed.pause-changed',
  'feed.posting-restored',
  'support.reply',
  'calendar.sync-stopped',
  'resource.added',
  'billing.payment-failed',
  'billing.receipt',
  'billing.subscription-ended',
] as const;
export type NotificationKey = (typeof NOTIFICATION_KEYS)[number];

/** The placeholders an administrator can use, written {{name}} in stored words. */
export const NOTIFICATION_FIELDS = [
  { key: 'firstName', label: 'First name', example: 'Chiamaka' },
  { key: 'partnerName', label: 'Partner name', example: 'Daniel Ubani' },
  { key: 'sessionTitle', label: 'Session title', example: 'Pharmacology practice' },
  { key: 'sessionTime', label: 'Session time', example: 'Tue 14 Sep, 6:00 PM' },
  { key: 'sessionLength', label: 'Session length', example: '60 minutes' },
  { key: 'messagePreview', label: 'Message preview', example: 'Shall we go through receptors?' },
  { key: 'count', label: 'Count', example: '3' },
  { key: 'groupName', label: 'Group name', example: 'Final FRCA, Sep 2027' },
  { key: 'link', label: 'Link', example: 'https://app.studipod.com/sessions' },
  { key: 'announcementTitle', label: 'Announcement title', example: 'New: study groups' },
  {
    key: 'announcementBody',
    label: 'Announcement message',
    example: 'Create a study group for your exam and invite your partners.',
  },
  { key: 'reaction', label: 'Reaction', example: '👍' },
  { key: 'examName', label: 'Exam name', example: 'Final FRCA' },
  { key: 'examMonth', label: 'Exam month', example: 'March 2027' },
  { key: 'days', label: 'Days', example: '30' },
  { key: 'newPeople', label: 'New people', example: '3 new people' },
  { key: 'newExams', label: 'New exams', example: 'Final FRCA and 2 more exams' },
  {
    key: 'weekSummary',
    label: 'Week summary',
    example: '2 sessions this week, 1 new partner and 41 days to Final FRCA',
  },
  { key: 'feedItem', label: 'Feed item', example: 'post' },
  { key: 'feedReason', label: 'Feed reason', example: 'Shares answers to a live exam.' },
  {
    key: 'feedOutcome',
    label: 'Report outcome',
    example: 'We removed it from the feed.',
  },
  { key: 'pauseEnds', label: 'Pause ends', example: 'Tue 22 Dec 2026' },
  { key: 'postPreview', label: 'Post preview', example: 'My oxygen cascade notes' },
  {
    key: 'commentPreview',
    label: 'Comment preview',
    example: 'Brilliant, saving this for Thursday.',
  },
  {
    key: 'resourceTitle',
    label: 'Resource title',
    example: 'PLAB 1 High Yield Revision Checklist',
  },
  { key: 'planName', label: 'Plan name', example: 'Plus' },
  { key: 'amount', label: 'Amount', example: '$9.99' },
  { key: 'billingDate', label: 'Billing date', example: 'Fri 1 Jan 2027' },
] as const;
export type NotificationFieldKey = (typeof NOTIFICATION_FIELDS)[number]['key'];
export type NotificationData = Partial<Record<NotificationFieldKey, string>>;

export interface TemplateCopy {
  readonly title: string;
  readonly body: string;
}

export interface CatalogueEntry {
  readonly key: NotificationKey;
  readonly group: NotificationGroup;
  readonly channels: readonly NotificationChannel[];
  /** Safety messages: people and administrators can't turn them off. */
  readonly isAlwaysOn: boolean;
  /** The admin name. */
  readonly name: string;
  /** When it is sent, in a sentence. */
  readonly sentWhen: string;
  /** The email that carries it, when it has an email. */
  readonly emailTemplate: EmailTemplateKey | null;
  readonly defaults: Partial<Record<TemplateChannel, TemplateCopy>>;
  /** The words used when the template renders empty (for example a removed message). */
  readonly fallbackBody: string;
}

const both = (title: string, body: string, push?: TemplateCopy) => ({
  inApp: { title, body },
  push: push ?? { title, body },
});

export const NOTIFICATION_CATALOGUE: readonly CatalogueEntry[] = [
  {
    key: 'message.received',
    group: 'messages',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'New message',
    sentWhen:
      'Someone writes to you. The email goes only if the message is still unread 15 minutes later, once per conversation until it is read. Muted conversations get the in-app notice only.',
    emailTemplate: 'candidate.new-message',
    defaults: both('{{partnerName}} sent you a message', '{{messagePreview}}', {
      title: '{{partnerName}}',
      body: '{{messagePreview}}',
    }),
    fallbackBody: 'Open the conversation to read it.',
  },
  {
    key: 'session.requested',
    group: 'sessions',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'New session request',
    sentWhen: 'A partner asks you to study together.',
    emailTemplate: 'candidate.session-request',
    defaults: both(
      'New session request',
      '{{partnerName}} asked you to study {{sessionTitle}} on {{sessionTime}}.',
    ),
    fallbackBody: 'Open Sessions to answer.',
  },
  {
    key: 'session.accepted',
    group: 'sessions',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Session booked',
    sentWhen: 'Someone accepts your session request.',
    emailTemplate: 'candidate.session-booked',
    defaults: both(
      'Session booked',
      '{{partnerName}} accepted {{sessionTitle}} on {{sessionTime}}.',
    ),
    fallbackBody: 'Open Sessions to see the details.',
  },
  {
    key: 'session.declined',
    group: 'sessions',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Request declined',
    sentWhen: 'Someone declines your session request or the new time you suggested.',
    emailTemplate: 'candidate.session-declined',
    defaults: both('Request declined', '{{partnerName}} can’t make {{sessionTitle}}.'),
    fallbackBody: 'Open Sessions to suggest another time.',
  },
  {
    key: 'session.moved',
    group: 'sessions',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Session moved',
    sentWhen: 'Someone suggests a new time for a session, or accepts the one you suggested.',
    emailTemplate: 'candidate.session-moved',
    defaults: both(
      'Session time changed',
      '{{sessionTitle}} with {{partnerName}}: new time {{sessionTime}}.',
    ),
    fallbackBody: 'Open Sessions to see the new time.',
  },
  {
    key: 'session.cancelled',
    group: 'sessions',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Session cancelled',
    sentWhen: 'A session you were booked into is cancelled, by a partner or by StudiPod.',
    emailTemplate: 'candidate.session-cancelled',
    defaults: both('Session cancelled', '{{sessionTitle}} on {{sessionTime}} was cancelled.'),
    fallbackBody: 'Open Sessions to book another time.',
  },
  {
    key: 'session.reminder',
    group: 'reminders',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Session reminder',
    sentWhen: 'Before a booked session, at the times set in Reminder rules › Session.',
    emailTemplate: 'candidate.session-reminder',
    defaults: both(
      'Your session is coming up',
      '{{sessionTitle}} with {{partnerName}} starts {{sessionTime}}.',
    ),
    fallbackBody: 'Open Sessions to see the details.',
  },
  {
    key: 'session.room-open',
    group: 'reminders',
    channels: ['push', 'inApp'],
    isAlwaysOn: false,
    name: 'Room is open',
    sentWhen: 'The study room opens, 10 minutes before a booked session.',
    emailTemplate: null,
    defaults: both('Your room is open', '{{sessionTitle}} starts in 10 minutes. Join when ready.'),
    fallbackBody: 'Your study room is open.',
  },
  {
    key: 'session.missed',
    group: 'reminders',
    channels: ['email'],
    isAlwaysOn: false,
    name: 'Missed session',
    sentWhen: 'A partner marks that you didn’t join a session.',
    emailTemplate: 'candidate.session-missed',
    defaults: {},
    fallbackBody: '',
  },
  {
    key: 'moderation.notice',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Decision about your account',
    sentWhen:
      'Moderation warns, restricts, suspends or blocks you after a report. The email is sent separately and stays.',
    emailTemplate: null,
    defaults: {
      inApp: {
        title: 'A decision about your account',
        body: 'Open Account standing to see what it means and how to appeal.',
      },
    },
    fallbackBody: 'Open Account standing to see the details.',
  },
  {
    key: 'moderation.report-reviewed',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Report reviewed',
    sentWhen: 'Moderation closes a report you sent.',
    emailTemplate: null,
    defaults: {
      inApp: {
        title: 'We reviewed your report',
        body: 'Thanks for telling us. Open Account standing to see the outcome.',
      },
    },
    fallbackBody: 'Open Account standing to see the outcome.',
  },
  {
    key: 'moderation.appeal-answered',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Appeal answered',
    sentWhen: 'Someone on the team answers your appeal.',
    emailTemplate: null,
    defaults: {
      inApp: {
        title: 'We answered your appeal',
        body: 'Open Account standing to see our answer.',
      },
    },
    fallbackBody: 'Open Account standing to see our answer.',
  },
  {
    key: 'account.come-back',
    group: 'reminders',
    channels: ['email'],
    isAlwaysOn: false,
    name: 'Come back',
    sentWhen:
      'You haven’t used StudiPod for a while (Reminder rules › Inactivity). Off unless an administrator turns it on.',
    emailTemplate: 'candidate.come-back',
    defaults: {},
    fallbackBody: '',
  },
  {
    key: 'account.exam-day',
    group: 'reminders',
    channels: ['email', 'push'],
    isAlwaysOn: false,
    name: 'Exam day',
    sentWhen:
      'The morning of an exam day you added in your profile (Reminder rules › Inactivity). Off unless an administrator turns it on.',
    emailTemplate: 'candidate.exam-day',
    defaults: {
      push: {
        title: 'Good luck today',
        body: 'Your exam is today, {{firstName}}. You’ve got this.',
      },
    },
    fallbackBody: 'Good luck today.',
  },
  {
    key: 'group.message',
    group: 'messages',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'New group message',
    sentWhen:
      'Someone writes in a study group you are in. One in-app notice per group until you read it. Muted groups get nothing.',
    emailTemplate: null,
    defaults: both('{{partnerName}} in {{groupName}}', '{{messagePreview}}', {
      title: '{{groupName}}',
      body: '{{partnerName}}: {{messagePreview}}',
    }),
    fallbackBody: 'Open the group to read it.',
  },
  {
    key: 'group.invited',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Group invitation',
    sentWhen: 'The admin or a moderator of a study group invites you to join it.',
    emailTemplate: null,
    defaults: both('Study group invitation', '{{partnerName}} invited you to join {{groupName}}.'),
    fallbackBody: 'Open Groups to answer.',
  },
  {
    key: 'group.suspended',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Group suspended',
    sentWhen:
      'StudiPod suspends a study group you are in. Its chat is read-only until it is restored.',
    emailTemplate: null,
    defaults: both(
      'Group suspended',
      '{{groupName}} was suspended by StudiPod. You can read it but not write.',
    ),
    fallbackBody: 'A study group you are in was suspended.',
  },
  {
    key: 'group.restored',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Group restored',
    sentWhen: 'StudiPod restores a study group you are in after a suspension.',
    emailTemplate: null,
    defaults: both('Group restored', '{{groupName}} is open again. You can write in it.'),
    fallbackBody: 'A study group you are in is open again.',
  },
  {
    key: 'partner.request-received',
    group: 'partners',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Partner request',
    sentWhen:
      'Someone asks you to be their study partner. Never between people who blocked each other.',
    emailTemplate: 'candidate.partner-request',
    defaults: both('New partner request', '{{partnerName}} wants to be your study partner.'),
    fallbackBody: 'Open Find partners › Requests to answer.',
  },
  {
    key: 'partner.request-accepted',
    group: 'partners',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Partner request accepted',
    sentWhen:
      'Someone accepts your partner request. Declined, withdrawn and expired requests are private and send nothing.',
    emailTemplate: 'candidate.partner-accepted',
    defaults: both(
      'Partner request accepted',
      '{{partnerName}} accepted your request. You can message them now.',
    ),
    fallbackBody: 'Open Find partners › My partners to say hello.',
  },
  {
    key: 'account.announcement',
    group: 'announcements',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Announcement',
    sentWhen:
      'An administrator sends an announcement to every candidate (Notifications › Announcements). In-app always; push and email when the administrator chose them.',
    emailTemplate: 'candidate.announcement',
    defaults: both('{{announcementTitle}}', '{{announcementBody}}'),
    fallbackBody: 'News from StudiPod.',
  },
  ...EVENT_NOTIFICATIONS,
  ...SCHEDULED_NOTIFICATIONS,
  ...FEEDBACK_NOTIFICATIONS,
  ...FEED_NOTIFICATIONS,
  ...SUPPORT_NOTIFICATIONS,
  ...CALENDAR_NOTIFICATIONS,
  ...RESOURCE_NOTIFICATIONS,
  ...BILLING_NOTIFICATIONS,
];

const BY_KEY = new Map<string, CatalogueEntry>(NOTIFICATION_CATALOGUE.map((e) => [e.key, e]));
const BY_EMAIL = new Map<string, CatalogueEntry>(
  NOTIFICATION_CATALOGUE.filter((e) => e.emailTemplate !== null).map((e) => [
    e.emailTemplate as string,
    e,
  ]),
);

export function findEntry(key: string): CatalogueEntry | undefined {
  return BY_KEY.get(key);
}

export function getEntry(key: NotificationKey): CatalogueEntry {
  const entry = BY_KEY.get(key);
  if (!entry) throw new Error(`Unknown notification ${key}`);
  return entry;
}

/** The notification an email template carries, if it carries one. */
export function entryForEmail(templateKey: string): CatalogueEntry | undefined {
  return BY_EMAIL.get(templateKey);
}

/** The key the delivery log uses for an email: the notification key, else the email key. */
export function deliveryKeyForEmail(templateKey: string): string {
  return BY_EMAIL.get(templateKey)?.key ?? templateKey;
}

const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;
const SINGLE_BRACE = /\{\s*([A-Za-z][A-Za-z ]*[A-Za-z])\s*\}/g;
const FIELD_BY_LABEL = new Map<string, string>(
  NOTIFICATION_FIELDS.map((field) => [field.label.toLowerCase(), field.key]),
);
const FIELD_KEYS = new Set<string>(NOTIFICATION_FIELDS.map((field) => field.key));

/**
 * The editor shows placeholders as "{first name}"; they are stored as "{{firstName}}".
 * Accepts both, so either form can be sent. Unknown "{…}" text is left alone (and then
 * reported by {@link checkTemplate} if it looks like a placeholder).
 */
export function normalisePlaceholders(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(SINGLE_BRACE, (whole, label: string, offset: number, all: string) => {
      if (all[offset - 1] === '{') return whole;
      const key = FIELD_BY_LABEL.get(label.trim().toLowerCase().replace(/\s+/g, ' '));
      return key ? `{{${key}}}` : whole;
    })
    .trim();
}

/** Fills {{name}} with the value; missing values become empty text. */
export function renderText(text: string, data: NotificationData): string {
  return text
    .replace(PLACEHOLDER, (_whole, name: string) => (data as Record<string, string>)[name] ?? '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export type TemplateProblem =
  | { readonly field: 'title' | 'body'; readonly problem: 'unknown_field'; readonly name: string }
  | { readonly field: 'title' | 'body'; readonly problem: 'too_long'; readonly max: number };

/** The first thing wrong with push or in-app words, or null when they can be published. */
export function checkTemplate(
  channel: TemplateChannel,
  copy: TemplateCopy,
): TemplateProblem | null {
  for (const field of ['title', 'body'] as const) {
    const value = copy[field];
    const unknown = [...value.matchAll(PLACEHOLDER)]
      .map((match) => match[1] ?? '')
      .find((name) => !FIELD_KEYS.has(name));
    if (unknown !== undefined) return { field, problem: 'unknown_field', name: unknown };
    const single = [...value.replace(PLACEHOLDER, '').matchAll(SINGLE_BRACE)][0]?.[1];
    if (single !== undefined) return { field, problem: 'unknown_field', name: single };
    const max = TEMPLATE_LIMITS[channel][field];
    if (value.length > max) return { field, problem: 'too_long', max };
  }
  return null;
}

/** Renders a title and body, falling back to the entry's words when the body comes out empty. */
export function renderCopy(
  entry: CatalogueEntry,
  copy: TemplateCopy,
  data: NotificationData,
): TemplateCopy {
  const title = renderText(copy.title, data) || entry.name;
  const body = renderText(copy.body, data) || entry.fallbackBody;
  return { title, body };
}

/** A message preview for push and in-app: one line, at most 80 characters. */
export function messagePreview(text: string, max = 80): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

/** The webapp path a notification opens. */
export function hrefFor(key: string, data: Readonly<Record<string, unknown>>): string {
  if (key === 'message.received' && typeof data.conversationId === 'string') {
    return `/messages/${data.conversationId}`;
  }
  if (key === 'group.message' && typeof data.conversationId === 'string') {
    return `/messages/${data.conversationId}`;
  }
  if (key === 'group.invited') return '/groups?tab=invitations';
  const eventHref = eventHrefFor(key, data);
  if (eventHref) return eventHref;
  const scheduledHref = scheduledHrefFor(key, data);
  if (scheduledHref) return scheduledHref;
  const feedbackHref = feedbackHrefFor(key, data);
  if (feedbackHref) return feedbackHref;
  const feedHref = feedHrefFor(key);
  if (feedHref) return feedHref;
  const supportHref = supportHrefFor(key, data);
  if (supportHref) return supportHref;
  const calendarHref = calendarHrefFor(key);
  if (calendarHref) return calendarHref;
  const resourceHref = resourceHrefFor(key, data);
  if (resourceHref) return resourceHref;
  const billingHref = billingHrefFor(key, data);
  if (billingHref) return billingHref;
  if (key.startsWith('group.') && typeof data.groupId === 'string') {
    return `/groups/${data.groupId}`;
  }
  if (key === 'session.requested') return '/sessions?tab=requests';
  if (key.startsWith('session.')) return '/sessions';
  if (key.startsWith('moderation.')) return '/settings/account-standing';
  if (key === 'partner.request-received') return '/partners?tab=requests';
  if (key === 'partner.request-accepted') return '/partners?tab=partners';
  if (key === 'account.announcement') return '/notifications';
  return '/';
}
