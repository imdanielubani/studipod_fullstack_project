import {
  NOTIFICATIONS_PAGE_SIZE,
  PREFERENCE_GROUPS,
  type NotificationActor,
  type NotificationPreferences,
  type NotificationsApi,
  type NotificationView,
  type PreferencesChange,
} from './contract';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Answers arrive after a short pause, like the real API on a good connection. */
const MOCK_DELAY_MS = 250;
const later = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), MOCK_DELAY_MS));

/**
 * The public key of the widely used Web Push demo key pair. Public by design: the browser
 * needs a well-formed key to subscribe; the mock never sends anything.
 */
export const MOCK_PUSH_PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

const person = (id: string, name: string): NotificationActor => ({
  id,
  name,
  initials: name
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase(),
  avatarUrl: null,
});

const SARAH = person('u-sarah', 'Sarah Kelly');
const MAYA = person('u-maya', 'Maya Thompson');
const CHIDI = person('u-chidi', 'Chidi Okafor');
const RAHUL = person('u-rahul', 'Rahul Patel');
const BEN = person('u-ben', 'Ben Taylor');
const JOSEPH = person('u-joseph', 'Joseph Adeyemi');
const AMARA = person('u-amara', 'Amara Nwosu');
const DANIEL = person('u-daniel', 'Daniel Mensah');

type Seed = Omit<NotificationView, 'id' | 'createdAt'> & { agoMs: number };

/** Example notifications, one of each type the backend sends in the app. */
const SEEDS: readonly Seed[] = [
  {
    type: 'message.received',
    title: 'New message from Sarah Kelly',
    body: '“See you at 19:00!”',
    href: '/messages/c-sarah',
    isUnread: true,
    actor: SARAH,
    agoMs: 12 * MINUTE_MS,
  },
  {
    type: 'partner.request-received',
    title: 'New partner request',
    body: 'Amara Nwosu wants to be your study partner.',
    href: '/partners?tab=requests',
    isUnread: true,
    actor: AMARA,
    agoMs: 40 * MINUTE_MS,
  },
  {
    type: 'session.requested',
    title: 'Maya Thompson wants to practise Physiology',
    body: 'Sun 29 Nov, 14:00 to 15:00',
    href: '/sessions?tab=requests',
    isUnread: true,
    actor: MAYA,
    agoMs: 2 * HOUR_MS,
  },
  {
    type: 'group.invited',
    title: 'Ben Turner invited you to ICM viva practice',
    body: 'Accept to join the group and its chat.',
    href: '/groups?tab=invitations',
    isUnread: true,
    actor: person('u-ben-turner', 'Ben Turner'),
    agoMs: 3 * HOUR_MS,
  },
  {
    type: 'session.room-open',
    title: 'Your room is open',
    body: 'Pharmacology practice with Sarah Kelly starts in 10 minutes.',
    href: '/sessions',
    isUnread: true,
    actor: null,
    agoMs: 4 * HOUR_MS,
  },
  {
    type: 'session.reminder',
    title: 'Tomorrow: Pharmacology practice with Sarah Kelly',
    body: 'Thu 26 Nov, 19:00 to 20:00. The room opens at 18:50.',
    href: '/sessions',
    isUnread: false,
    actor: null,
    agoMs: 1 * DAY_MS + 2 * HOUR_MS,
  },
  {
    type: 'partner.request-accepted',
    title: 'Partner request accepted',
    body: 'Daniel Mensah accepted your request. You can message them now.',
    href: '/partners?tab=partners',
    isUnread: false,
    actor: DANIEL,
    agoMs: 1 * DAY_MS + 6 * HOUR_MS,
  },
  {
    type: 'account.announcement',
    title: 'Study groups are here',
    body: 'Create a group for your exam, plan sessions together and chat in one place.',
    href: '/notifications',
    isUnread: true,
    actor: null,
    agoMs: 2 * DAY_MS,
  },
  {
    type: 'session.accepted',
    title: 'Chidi Okafor accepted your session',
    body: 'Exam practice, Tue 1 Dec, 19:00 to 20:00',
    href: '/sessions',
    isUnread: false,
    actor: CHIDI,
    agoMs: 3 * DAY_MS,
  },
  {
    type: 'moderation.report-reviewed',
    title: 'We reviewed your report',
    body: 'Thank you for telling us. See what we did in Account standing.',
    href: '/settings/account-standing',
    isUnread: false,
    actor: null,
    agoMs: 4 * DAY_MS,
  },
  {
    type: 'session.moved',
    title: 'Chidi Okafor moved Exam practice',
    body: 'Fri 20 Nov, now 19:00 to 20:00 (was 18:00)',
    href: '/sessions',
    isUnread: false,
    actor: CHIDI,
    agoMs: 8 * DAY_MS,
  },
  {
    type: 'session.declined',
    title: 'Ben Taylor declined your request',
    body: 'Clinical anaesthesia, Sat 21 Nov, 10:00',
    href: '/sessions',
    isUnread: false,
    actor: BEN,
    agoMs: 9 * DAY_MS,
  },
  {
    type: 'session.cancelled',
    title: 'Rahul Patel cancelled Pharmacology',
    body: 'Thu 5 Nov, 19:00. Cancelled 5 hours before.',
    href: '/sessions',
    isUnread: false,
    actor: RAHUL,
    agoMs: 12 * DAY_MS,
  },
  {
    type: 'message.received',
    title: '3 new messages from Joseph Adeyemi',
    body: '“Shall we try the airway questions next time?”',
    href: '/messages/c-joseph',
    isUnread: false,
    actor: JOSEPH,
    agoMs: 14 * DAY_MS,
  },
];

/** Older weekly reminders, so "Show older notifications" has more to load. */
function olderReminders(count: number): Seed[] {
  return Array.from({ length: count }, (_, index) => ({
    type: 'session.reminder',
    title: 'Reminder: Physiology practice with Maya Thompson',
    body: 'Today at 19:00. The room opens at 18:50.',
    href: '/sessions',
    isUnread: false,
    actor: null,
    agoMs: (16 + index * 2) * DAY_MS,
  }));
}

export function sampleNotifications(now = Date.now()): NotificationView[] {
  return [...SEEDS, ...olderReminders(16)].map(({ agoMs, ...seed }, index) => ({
    ...seed,
    id: `n-${index + 1}`,
    createdAt: new Date(now - agoMs).toISOString(),
  }));
}

function defaultPreferences(): NotificationPreferences {
  return {
    groups: PREFERENCE_GROUPS.map((group) => ({
      group,
      email: group !== 'messages',
      push: true,
      canChange: group !== 'account',
    })),
    quietHours: { start: '22:00', end: '07:00' },
    push: { isAvailable: true, publicKey: MOCK_PUSH_PUBLIC_KEY },
  };
}

function applyChange(
  preferences: NotificationPreferences,
  change: PreferencesChange,
): NotificationPreferences {
  return {
    ...preferences,
    groups: preferences.groups.map((entry) => {
      const patch = change.groups?.find((item) => item.group === entry.group);
      if (!patch || !entry.canChange) return entry;
      return { ...entry, email: patch.email ?? entry.email, push: patch.push ?? entry.push };
    }),
    quietHours: change.quietHours === undefined ? preferences.quietHours : change.quietHours,
  };
}

/** In-memory Notifications API for development without a backend (and the sample). */
export function createMockNotificationsApi(
  items: NotificationView[] = sampleNotifications(),
): NotificationsApi {
  let notifications = items;
  let preferences = defaultPreferences();
  const subscriptions = new Set<string>();
  const unread = () => notifications.filter((item) => item.isUnread).length;

  return {
    list: ({ cursor = null, limit = NOTIFICATIONS_PAGE_SIZE } = {}) => {
      const start = cursor ? notifications.findIndex((item) => item.id === cursor) + 1 : 0;
      const page = notifications.slice(start, start + limit);
      const last = page.at(-1);
      const hasMore = start + limit < notifications.length;
      return later({
        items: page,
        nextCursor: hasMore && last ? last.id : null,
        unreadCount: unread(),
      });
    },
    unreadCount: () => later(unread()),
    remove: (id) => {
      // One that is already gone counts as deleted, as with the API.
      notifications = notifications.filter((item) => item.id !== id);
      return later(undefined);
    },
    clear: ({ upTo } = {}) => {
      const limit = upTo ? Date.parse(upTo) : Number.POSITIVE_INFINITY;
      const kept = notifications.filter((item) => Date.parse(item.createdAt) > limit);
      const deleted = notifications.length - kept.length;
      notifications = kept;
      return later({ deleted, unreadCount: unread() });
    },
    markRead: (ids) => {
      const chosen = ids ? new Set(ids) : null;
      notifications = notifications.map((item) =>
        !chosen || chosen.has(item.id) ? { ...item, isUnread: false } : item,
      );
      return later(undefined);
    },
    preferences: () => later(preferences),
    updatePreferences: (change) => {
      preferences = applyChange(preferences, change);
      return later(preferences);
    },
    subscribePush: (subscription) => {
      subscriptions.add(subscription.endpoint);
      return later({ id: `push-${subscriptions.size}` });
    },
    unsubscribePush: (endpoint) => {
      subscriptions.delete(endpoint);
      return later(undefined);
    },
    // The sample API has no push service: it only says how many browsers would get it.
    sendTestPush: (endpoint) =>
      later({ sent: endpoint ? Number(subscriptions.has(endpoint)) : subscriptions.size }),
  };
}
