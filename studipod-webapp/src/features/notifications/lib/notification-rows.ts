import { create } from 'zustand';

import type {
  GroupPreference,
  NotificationPreferences,
  PreferencesChange,
  PreferenceGroup,
} from '../api';

/**
 * Settings › Notifications rows (design "Notification settings", 17 Dec 2026): what each row
 * is about and the saved groups (studipod-backend `/notifications/preferences`) behind it.
 * Each row shows email and push from its groups and saves a change to every one of them, so
 * rows that share a group move together. In-app is always on (the API has no switch for it).
 * A channel is "always" where the notices are always sent (account notices, receipts and
 * security emails) and "never" where none of the row's notices go that way.
 */
export const NOTIFICATION_SECTIONS = [
  'sessions',
  'partners',
  'messagesGroups',
  'feed',
  'accountBilling',
] as const;
export type NotificationSection = (typeof NOTIFICATION_SECTIONS)[number];

export const CHANNELS = ['inApp', 'email', 'push'] as const;
export type Channel = (typeof CHANNELS)[number];
export type RowChoices = Record<Channel, boolean>;

export const REMINDER_TIMES = ['day', 'hour', 'tenMinutes'] as const;
export type ReminderTime = (typeof REMINDER_TIMES)[number];
export const REMINDER_MINUTES: Record<ReminderTime, number> = {
  day: 24 * 60,
  hour: 60,
  tenMinutes: 10,
};

export const DIGESTS = ['instant', 'daily', 'weekly'] as const;
export type Digest = (typeof DIGESTS)[number];
/** When the daily and weekly digests go out ("Daily at 08:00"). */
export const DIGEST_TIME = '08:00';

export const ROW_IDS = [
  'bookingRequests',
  'sessionReplies',
  'sessionReminders',
  'sessionChanges',
  'partnerRequests',
  'partnerReplies',
  'newMessages',
  'groupInvitations',
  'groupUpdates',
  'feedActivity',
  'videoMinutes',
  'payments',
  'security',
  'yourData',
  'examRequests',
  'reports',
] as const;
export type RowId = (typeof ROW_IDS)[number];

export type NotificationRow = {
  id: RowId;
  section: NotificationSection;
  /** The saved groups behind its email and push switches; a change saves to all of them. */
  groups: readonly PreferenceGroup[];
  /** Channels always sent, whatever the groups say (security and receipt emails). */
  always: readonly Channel[];
  /** Channels none of its notices are sent on: no switch, shown as never sent. */
  never: readonly Channel[];
  extra?: 'reminders' | 'digest';
};

const row = (
  id: RowId,
  section: NotificationSection,
  groups: readonly PreferenceGroup[],
  options: Partial<Pick<NotificationRow, 'always' | 'never' | 'extra'>> = {},
): NotificationRow => ({
  id,
  section,
  groups,
  always: options.always ?? [],
  never: options.never ?? [],
  ...(options.extra ? { extra: options.extra } : {}),
});

/** Account notices (decisions, reports, data and security) have no push. */
const ACCOUNT = { always: ['email'], never: ['push'] } as const satisfies Partial<NotificationRow>;

export const NOTIFICATION_ROWS: readonly NotificationRow[] = [
  // Requests, replies, new times and cancellations are one saved group, "sessions".
  row('bookingRequests', 'sessions', ['sessions']),
  row('sessionReplies', 'sessions', ['sessions']),
  row('sessionReminders', 'sessions', ['reminders'], { extra: 'reminders' }),
  row('sessionChanges', 'sessions', ['sessions']),
  row('partnerRequests', 'partners', ['partners']),
  row('partnerReplies', 'partners', ['partners']),
  row('newMessages', 'messagesGroups', ['messages']),
  // Invitations come in the app and by push, never by email.
  row('groupInvitations', 'messagesGroups', ['groups'], { never: ['email'] }),
  row('groupUpdates', 'messagesGroups', ['groups'], { extra: 'digest' }),
  // Likes, comments and replies on your posts, reels and comments: never emailed.
  row('feedActivity', 'feed', ['feed'], { never: ['email'] }),
  row('videoMinutes', 'accountBilling', ['billing']),
  // Receipts always come by email.
  row('payments', 'accountBilling', ['billing'], { always: ['email'] }),
  row('security', 'accountBilling', ['account'], ACCOUNT),
  row('yourData', 'accountBilling', ['account'], ACCOUNT),
  // Answers about exams and professions you asked for: in the app and by push.
  row('examRequests', 'accountBilling', ['updates'], { never: ['email'] }),
  // Report outcomes are in-app notices only.
  row('reports', 'accountBilling', ['account'], { never: ['email', 'push'] }),
];

export const rowsIn = (section: NotificationSection) =>
  NOTIFICATION_ROWS.filter((entry) => entry.section === section);

export const findRow = (id: string | null) =>
  NOTIFICATION_ROWS.find((entry) => entry.id === id) ?? null;

/** How a channel shows on a row: a switch, "Always", or never sent. */
export type ChannelState = 'switch' | 'always' | 'never';

/** The row's saved groups as the API sent them (one it doesn't send is left out). */
function savedGroupsOf(
  entry: NotificationRow,
  preferences: NotificationPreferences,
): GroupPreference[] {
  return preferences.groups.filter((group) => entry.groups.includes(group.group));
}

export function channelState(
  entry: NotificationRow,
  channel: Channel,
  preferences: NotificationPreferences,
): ChannelState {
  if (entry.never.includes(channel)) return 'never';
  if (channel === 'inApp' || entry.always.includes(channel)) return 'always';
  const saved = savedGroupsOf(entry, preferences);
  // A group the account can't change (account notices), or none the API knows: always sent.
  if (saved.length === 0 || saved.some((group) => !group.canChange)) return 'always';
  return 'switch';
}

/** What a row shows: email and push on only while every one of its groups has them on. */
export function rowChoices(
  entry: NotificationRow,
  preferences: NotificationPreferences,
): RowChoices {
  const saved = savedGroupsOf(entry, preferences);
  const valueOf = (channel: Channel): boolean => {
    const state = channelState(entry, channel, preferences);
    if (state !== 'switch') return state === 'always';
    return saved.every((group) => (channel === 'email' ? group.email : group.push));
  };
  return { inApp: valueOf('inApp'), email: valueOf('email'), push: valueOf('push') };
}

/** The change that turns a row's email or push on or off, in every one of its groups. */
export function rowChange(
  entry: NotificationRow,
  channel: Exclude<Channel, 'inApp'>,
  isOn: boolean,
): PreferencesChange {
  return { groups: entry.groups.map((group) => ({ group, [channel]: isOn })) };
}

/**
 * When session reminders come and the group updates email digest: kept on this screen for
 * now (the API has no per-person setting for them yet).
 */
type RowsState = {
  /** Whose choices these are; another account starts again. */
  owner: string | null;
  reminders: readonly ReminderTime[];
  digest: Digest;
  startFor: (owner: string) => void;
  toggleReminder: (time: ReminderTime) => void;
  setDigest: (digest: Digest) => void;
};

export const useNotificationRows = create<RowsState>((set) => ({
  owner: null,
  reminders: ['day', 'hour'],
  digest: 'daily',
  startFor: (owner) =>
    set((state) =>
      state.owner === owner ? state : { owner, reminders: ['day', 'hour'], digest: 'daily' },
    ),
  toggleReminder: (time) =>
    set((state) => ({
      reminders: REMINDER_TIMES.filter((each) =>
        each === time ? !state.reminders.includes(time) : state.reminders.includes(each),
      ),
    })),
  setDigest: (digest) => set({ digest }),
}));
