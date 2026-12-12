import { personAt } from '@/features/moderation-management/api/mock-moderation-data';

import type {
  AdminRef,
  Channel,
  DeliveryStatus,
  NotificationGroup,
  ReasonCode,
  TemplateField,
} from './contract';

/**
 * Sample data for the development notifications API. The messages are the ones the
 * backend catalogue sends (no billing or group messages: neither exists yet), plus the
 * account emails that are always on. Candidates are the same people as the users mock.
 */
export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const ME: AdminRef = { id: 'adm_1', name: 'Daniel Ubani' };
export const KEMI: AdminRef = { id: 'adm_2', name: 'Kemi Adeyemi' };

export const FIELD_LABELS: Record<string, { label: string; example: string }> = {
  firstName: { label: 'first name', example: 'Chiamaka' },
  partnerName: { label: 'partner name', example: 'Rahul Menon' },
  sessionTitle: { label: 'session title', example: 'IELTS Academic speaking' },
  sessionTime: { label: 'session time', example: 'Thu 18 Dec, 19:00' },
  sessionLength: { label: 'session length', example: '45 minutes' },
  messagePreview: { label: 'message preview', example: 'Are you free on Thursday evening?' },
  count: { label: 'count', example: '3' },
  link: { label: 'link', example: 'studipod.com/sessions' },
};

export const fieldsOf = (keys: ReadonlyArray<string>): TemplateField[] =>
  keys.map((key) => ({ key, ...(FIELD_LABELS[key] ?? { label: key, example: key }) }));

const SESSION_FIELDS = [
  'firstName',
  'partnerName',
  'sessionTitle',
  'sessionTime',
  'sessionLength',
  'link',
];

type Wording = { title: string; body: string };

export type CatalogueEntry = {
  key: string;
  group: NotificationGroup;
  name: string;
  sentWhen: string;
  isAlwaysOn: boolean;
  /** Email template key for the email version, when there is one. */
  emailKey?: string;
  /** Off until an administrator turns it on. */
  isOffByDefault?: boolean;
  fields: ReadonlyArray<string>;
  push?: Wording;
  inApp?: Wording;
};

/** The backend catalogue (notification-catalogue.ts), in the order the lists show it. */
export const CATALOGUE: ReadonlyArray<CatalogueEntry> = [
  {
    key: 'message.received',
    group: 'messages',
    name: 'New message',
    sentWhen: 'Someone writes to you',
    isAlwaysOn: false,
    emailKey: 'candidate.new-message',
    fields: ['firstName', 'partnerName', 'messagePreview', 'count', 'link'],
    push: { title: '{{partnerName}}', body: '{{messagePreview}}' },
    inApp: { title: 'New message from {{partnerName}}', body: '{{messagePreview}}' },
  },
  {
    key: 'session.requested',
    group: 'sessions',
    name: 'New session request',
    sentWhen: 'Someone asks for a session',
    isAlwaysOn: false,
    emailKey: 'candidate.session-requested',
    fields: SESSION_FIELDS,
    push: {
      title: 'New session request',
      body: '{{partnerName}} asked to study {{sessionTitle}} on {{sessionTime}}.',
    },
    inApp: {
      title: '{{partnerName}} asked for a session',
      body: '{{sessionTitle}} on {{sessionTime}}. Accept, decline or suggest a new time.',
    },
  },
  {
    key: 'session.accepted',
    group: 'sessions',
    name: 'Session booked',
    sentWhen: 'A session is booked',
    isAlwaysOn: false,
    emailKey: 'candidate.session-booked',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session booked',
      body: 'You’re studying {{sessionTitle}} with {{partnerName}} on {{sessionTime}}.',
    },
    inApp: {
      title: 'Session booked with {{partnerName}}',
      body: '{{sessionTitle}} on {{sessionTime}}, {{sessionLength}}.',
    },
  },
  {
    key: 'session.declined',
    group: 'sessions',
    name: 'Request declined',
    sentWhen: 'A session request is declined',
    isAlwaysOn: false,
    emailKey: 'candidate.session-declined',
    fields: SESSION_FIELDS,
    push: {
      title: 'Request declined',
      body: '{{partnerName}} can’t make {{sessionTitle}}. Try another time.',
    },
    inApp: {
      title: '{{partnerName}} declined your request',
      body: 'They can’t make {{sessionTitle}} on {{sessionTime}}. Try another time.',
    },
  },
  {
    key: 'session.moved',
    group: 'sessions',
    name: 'Session moved',
    sentWhen: 'A new time is suggested or accepted',
    isAlwaysOn: false,
    emailKey: 'candidate.session-moved',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session moved',
      body: '{{partnerName}} suggested a new time for {{sessionTitle}}: {{sessionTime}}.',
    },
    inApp: {
      title: 'New time for {{sessionTitle}}',
      body: '{{partnerName}} suggested {{sessionTime}}.',
    },
  },
  {
    key: 'session.cancelled',
    group: 'sessions',
    name: 'Session cancelled',
    sentWhen: 'A session is cancelled',
    isAlwaysOn: false,
    emailKey: 'candidate.session-cancelled',
    fields: SESSION_FIELDS,
    push: {
      title: 'Session cancelled',
      body: '{{partnerName}} cancelled {{sessionTitle}} on {{sessionTime}}.',
    },
    inApp: {
      title: '{{partnerName}} cancelled a session',
      body: '{{sessionTitle}} on {{sessionTime}} won’t go ahead.',
    },
  },
  {
    key: 'session.reminder',
    group: 'reminders',
    name: 'Session reminder',
    sentWhen: 'Before a session, as set in Reminder rules',
    isAlwaysOn: false,
    emailKey: 'candidate.session-reminder',
    fields: SESSION_FIELDS,
    push: {
      title: 'Your session starts soon',
      body: 'You’re studying {{sessionTitle}} with {{partnerName}} at {{sessionTime}}.',
    },
    inApp: {
      title: 'Session with {{partnerName}} soon',
      body: '{{sessionTitle}} at {{sessionTime}}, {{sessionLength}}.',
    },
  },
  {
    key: 'session.room-open',
    group: 'reminders',
    name: 'Room is open',
    sentWhen: '10 minutes before a session',
    isAlwaysOn: false,
    fields: SESSION_FIELDS,
    push: { title: 'Your room is open', body: 'Join {{partnerName}} for {{sessionTitle}}.' },
    inApp: {
      title: 'Your room is open',
      body: '{{partnerName}} can join you for {{sessionTitle}} now.',
    },
  },
  {
    key: 'session.missed',
    group: 'reminders',
    name: 'Missed session',
    sentWhen: 'Someone doesn’t join',
    isAlwaysOn: false,
    emailKey: 'candidate.missed-session',
    fields: SESSION_FIELDS,
  },
  {
    key: 'moderation.notice',
    group: 'account',
    name: 'Decision about your account',
    sentWhen: 'A moderator decides on a report',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: {
      title: 'A decision about your account',
      body: 'Open Account standing to see what it means for you.',
    },
  },
  {
    key: 'moderation.report-reviewed',
    group: 'account',
    name: 'Report reviewed',
    sentWhen: 'A report they made is reviewed',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: {
      title: 'We reviewed your report',
      body: 'Thank you for telling us. Open Account standing to see the outcome.',
    },
  },
  {
    key: 'moderation.appeal-answered',
    group: 'account',
    name: 'Appeal answered',
    sentWhen: 'An appeal is answered',
    isAlwaysOn: true,
    fields: ['firstName', 'link'],
    inApp: { title: 'Your appeal was answered', body: 'Open Account standing to read the answer.' },
  },
  {
    key: 'account.come-back',
    group: 'reminders',
    name: 'Come back',
    sentWhen: 'After 14 days without studying',
    isAlwaysOn: false,
    isOffByDefault: true,
    emailKey: 'candidate.come-back',
    fields: ['firstName', 'link'],
  },
  {
    key: 'account.exam-day',
    group: 'reminders',
    name: 'Exam day',
    sentWhen: 'Before an exam day they added',
    isAlwaysOn: false,
    isOffByDefault: true,
    emailKey: 'candidate.exam-day',
    fields: ['firstName', 'link'],
    push: {
      title: 'Your exam is coming up',
      body: 'Good luck, {{firstName}}. Plan one last practice session.',
    },
  },
];

/** Account emails that already exist and can't be turned off. */
export const ALWAYS_ON_EMAILS: ReadonlyArray<{ key: string; name: string; sentWhen: string }> = [
  { key: 'candidate.verify-email', name: 'Verify email', sentWhen: 'Someone signs up' },
  { key: 'candidate.password-reset', name: 'Reset password', sentWhen: 'Someone forgets it' },
  {
    key: 'candidate.password-changed',
    name: 'Password changed',
    sentWhen: 'A password is changed',
  },
  {
    key: 'candidate.deactivation-requested',
    name: 'Delete request received',
    sentWhen: 'Someone asks to be deleted',
  },
  { key: 'candidate.account-closed', name: 'Account closed', sentWhen: 'An account is closed' },
  {
    key: 'candidate.moderation-suspended',
    name: 'Account suspended',
    sentWhen: 'A moderator suspends someone',
  },
  {
    key: 'candidate.appeal-answered',
    name: 'Appeal answered',
    sentWhen: 'An appeal is answered',
  },
];

/** Messages sent in the last 7 days, per message and channel (sample numbers). */
export function sampleSentCount(key: string, channel: Channel): number {
  if (key === 'account.come-back' || key === 'account.exam-day') return 0;
  const seed = [...`${key}:${channel}`].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (seed * 37) % 4200;
}

export type MockDelivery = {
  id: string;
  key: string;
  name: string;
  channel: Channel;
  person: number;
  status: DeliveryStatus;
  reason: ReasonCode | null;
  attempts: number;
  createdAt: number;
  lastTriedAt: number | null;
  ref: Record<string, string> | null;
  why: string;
  canSendAgain: boolean;
  /** When a message sent again arrives (sending turns into delivered). */
  settlesAt?: number;
  /** Sending it again fails, so the failure popup can be seen. */
  failsAgain?: boolean;
};

type Seed = [
  key: string,
  channel: Channel,
  person: number,
  status: DeliveryStatus,
  reason: ReasonCode | null,
  minutesAgo: number,
  attempts?: number,
];

/** Newest first: today and yesterday. */
const DELIVERY_SEEDS: ReadonlyArray<Seed> = [
  ['session.room-open', 'push', 11, 'delivered', null, 12],
  ['session.room-open', 'push', 1, 'delivered', null, 12],
  ['message.received', 'push', 8, 'skipped', 'turned-off-by-person', 15],
  ['session.accepted', 'inApp', 9, 'delivered', null, 20],
  ['candidate.verify-email', 'email', 2, 'delivered', null, 23],
  ['session.accepted', 'email', 11, 'delivered', null, 28],
  ['message.received', 'inApp', 3, 'delivered', null, 34],
  ['session.reminder', 'push', 12, 'skipped', 'quiet-hours', 41],
  ['session.moved', 'email', 4, 'failed', 'provider-error', 95, 3],
  ['session.moved', 'email', 13, 'failed', 'provider-error', 95, 3],
  ['session.requested', 'push', 0, 'skipped', 'no-device', 120],
  ['session.reminder', 'push', 7, 'failed', 'expired-subscription', 160, 1],
  ['candidate.password-reset', 'email', 5, 'failed', 'not-resendable', 190, 5],
  ['candidate.verify-email', 'email', 9, 'failed', 'invalid-address', 230, 1],
  ['moderation.notice', 'inApp', 6, 'delivered', null, 260],
  ['message.received', 'email', 3, 'delivered', null, 300],
  ['session.cancelled', 'push', 2, 'skipped', 'safety-only', 340],
  ['session.declined', 'inApp', 0, 'delivered', null, 380],
  ['session.reminder', 'email', 1, 'delivered', null, 420],
  ['moderation.report-reviewed', 'inApp', 12, 'delivered', null, 460],
  ['session.accepted', 'push', 4, 'delivered', null, 1500],
  ['session.reminder', 'email', 8, 'failed', 'provider-error', 1560, 5],
  ['message.received', 'push', 13, 'skipped', 'not-set-up', 1620],
  ['candidate.account-closed', 'email', 10, 'skipped', 'deletion-only', 1700],
  ['session.requested', 'email', 7, 'delivered', null, 1800],
  ['session.cancelled', 'inApp', 5, 'delivered', null, 1900],
  ['session.missed', 'email', 4, 'delivered', null, 2000],
  ['moderation.appeal-answered', 'inApp', 6, 'delivered', null, 2100],
];

const nameOf = (key: string): string =>
  CATALOGUE.find((entry) => entry.key === key)?.name ??
  ALWAYS_ON_EMAILS.find((entry) => entry.key === key)?.name ??
  key;

const RESENDABLE = new Set<ReasonCode>(['provider-error', 'expired-subscription']);

function refFor(key: string, index: number): { ref: Record<string, string> | null; why: string } {
  const hex = (0x41e6 + index * 0x13).toString(16);
  if (key.startsWith('session.')) {
    const verb: Record<string, string> = {
      'session.requested': 'requested',
      'session.accepted': 'booked',
      'session.declined': 'declined',
      'session.moved': 'moved',
      'session.cancelled': 'cancelled',
      'session.reminder': 'coming up',
      'session.room-open': 'room opened',
      'session.missed': 'missed',
    };
    return {
      ref: { sessionId: `ses_${hex}` },
      why: `Session SES-${hex} ${verb[key] ?? ''}`.trim(),
    };
  }
  if (key === 'message.received') {
    return { ref: { conversationId: `cnv_${hex}` }, why: 'A new message in a conversation' };
  }
  if (key.startsWith('moderation.')) {
    return { ref: { decisionId: `dec_${hex}` }, why: `Moderation decision DEC-${hex}` };
  }
  if (key === 'candidate.verify-email') return { ref: null, why: 'They signed up' };
  if (key === 'candidate.password-reset') return { ref: null, why: 'They asked to reset it' };
  return { ref: null, why: 'Their account changed' };
}

export function seedDeliveries(now: number): MockDelivery[] {
  return DELIVERY_SEEDS.map(
    ([key, channel, person, status, reason, minutesAgo, attempts = 1], index) => {
      const createdAt = now - minutesAgo * 60_000;
      const { ref, why } = refFor(key, index);
      const hex = (0x8e41c2 - index * 0x4b).toString(16);
      return {
        id: `0193f2c4-7a10-7c3e-9d2b-00000${hex}`,
        key,
        name: nameOf(key),
        channel,
        person,
        status,
        reason,
        attempts,
        createdAt,
        lastTriedAt: status === 'skipped' ? null : createdAt + (attempts - 1) * 2 * 60_000,
        ref,
        why,
        canSendAgain: status === 'failed' && reason !== null && RESENDABLE.has(reason),
        failsAgain: index === 9,
      };
    },
  );
}

export const personOf = (index: number) => personAt(index);
