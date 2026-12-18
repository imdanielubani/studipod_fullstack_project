import { create } from 'zustand';

import type { NotificationPreferences, PreferenceGroup } from '../api';

/**
 * Settings › Notifications rows (design "Notification settings", 17 Dec 2026): what each row
 * is about, which channels can be changed, and the saved group it starts from. Choices are
 * kept on this screen only for now; the saved groups stay as they are.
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
  /** The saved group this row starts from; null for rows that are new on this screen. */
  group: PreferenceGroup | null;
  /** Channels that are always on ("✓ Always"). */
  always: readonly Channel[];
  /** First choices for a row with no saved group (and for in-app, which isn't saved yet). */
  starts: RowChoices;
  extra?: 'reminders' | 'digest';
};

const ALL_ON: RowChoices = { inApp: true, email: true, push: true };
const row = (
  id: RowId,
  section: NotificationSection,
  group: PreferenceGroup | null,
  options: Partial<Pick<NotificationRow, 'always' | 'starts' | 'extra'>> = {},
): NotificationRow => ({
  id,
  section,
  group,
  always: options.always ?? [],
  starts: options.starts ?? ALL_ON,
  ...(options.extra ? { extra: options.extra } : {}),
});

export const NOTIFICATION_ROWS: readonly NotificationRow[] = [
  row('bookingRequests', 'sessions', 'sessions'),
  row('sessionReplies', 'sessions', 'sessions'),
  row('sessionReminders', 'sessions', 'reminders', { extra: 'reminders' }),
  row('sessionChanges', 'sessions', 'sessions', { always: ['email'] }),
  row('partnerRequests', 'partners', 'partners'),
  row('partnerReplies', 'partners', 'partners'),
  row('newMessages', 'messagesGroups', 'messages', {
    starts: { inApp: true, email: false, push: true },
  }),
  row('groupInvitations', 'messagesGroups', 'groups'),
  // Email for group updates comes as a digest, so the switch starts off.
  row('groupUpdates', 'messagesGroups', null, {
    starts: { inApp: true, email: false, push: true },
    extra: 'digest',
  }),
  // Likes, comments and replies on your posts, reels and comments (sent in-app and as push).
  row('feedActivity', 'feed', 'feed', { starts: { inApp: true, email: false, push: true } }),
  row('videoMinutes', 'accountBilling', null),
  row('payments', 'accountBilling', null, { always: ['email'] }),
  row('security', 'accountBilling', null, { always: ['inApp', 'email'] }),
  row('yourData', 'accountBilling', null, { always: ['inApp', 'email'] }),
  row('examRequests', 'accountBilling', 'updates'),
  row('reports', 'accountBilling', null),
];

export const rowsIn = (section: NotificationSection) =>
  NOTIFICATION_ROWS.filter((entry) => entry.section === section);

export const findRow = (id: string | null) =>
  NOTIFICATION_ROWS.find((entry) => entry.id === id) ?? null;

/** A row's first choices: email and push from its saved group, when it has one. */
export function startingChoices(
  entry: NotificationRow,
  preferences: NotificationPreferences,
): RowChoices {
  const saved = preferences.groups.find((group) => group.group === entry.group);
  const choices = saved?.canChange
    ? { ...entry.starts, email: saved.email, push: saved.push }
    : entry.starts;
  return withAlways(entry, choices);
}

function withAlways(entry: NotificationRow, choices: RowChoices): RowChoices {
  return entry.always.reduce((all, channel) => ({ ...all, [channel]: true }), choices);
}

type RowsState = {
  /** Whose choices these are; another account starts again. */
  owner: string | null;
  choices: Partial<Record<RowId, RowChoices>>;
  reminders: readonly ReminderTime[];
  digest: Digest;
  startFor: (owner: string, preferences: NotificationPreferences) => void;
  choose: (rowId: RowId, channel: Channel, isOn: boolean) => void;
  toggleReminder: (time: ReminderTime) => void;
  setDigest: (digest: Digest) => void;
};

export const useNotificationRows = create<RowsState>((set) => ({
  owner: null,
  choices: {},
  reminders: ['day', 'hour'],
  digest: 'daily',
  startFor: (owner, preferences) =>
    set((state) =>
      state.owner === owner
        ? state
        : {
            owner,
            choices: Object.fromEntries(
              NOTIFICATION_ROWS.map((entry) => [entry.id, startingChoices(entry, preferences)]),
            ),
            reminders: ['day', 'hour'],
            digest: 'daily',
          },
    ),
  choose: (rowId, channel, isOn) =>
    set((state) => {
      const entry = findRow(rowId);
      const current = state.choices[rowId];
      if (!entry || !current || entry.always.includes(channel)) return state;
      return { choices: { ...state.choices, [rowId]: { ...current, [channel]: isOn } } };
    }),
  toggleReminder: (time) =>
    set((state) => ({
      reminders: REMINDER_TIMES.filter((each) =>
        each === time ? !state.reminders.includes(time) : state.reminders.includes(each),
      ),
    })),
  setDigest: (digest) => set({ digest }),
}));
