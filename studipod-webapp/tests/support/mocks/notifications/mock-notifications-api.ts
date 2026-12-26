import { ApiError, COMMON_ERROR_CODES } from '@/lib/api/api-error';

import {
  NOTIFICATIONS_PAGE_SIZE,
  PREFERENCE_GROUPS,
  type NotificationActor,
  type NotificationPreferences,
  type NotificationsApi,
  type NotificationView,
  type PreferencesChange,
} from '@/features/notifications/api/contract';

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
    body: 'Sun 29 Nov, 2:00 PM to 3:00 PM',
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
    body: 'Thu 26 Nov, 7:00 PM to 8:00 PM. The room opens at 6:50 PM.',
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
    body: 'Exam practice, Tue 1 Dec, 7:00 PM to 8:00 PM',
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
    body: 'Fri 20 Nov, now 7:00 PM to 8:00 PM (was 6:00 PM)',
    href: '/sessions',
    isUnread: false,
    actor: CHIDI,
    agoMs: 8 * DAY_MS,
  },
  {
    type: 'session.declined',
    title: 'Ben Taylor declined your request',
    body: 'Clinical anaesthesia, Sat 21 Nov, 10:00 AM',
    href: '/sessions',
    isUnread: false,
    actor: BEN,
    agoMs: 9 * DAY_MS,
  },
  {
    type: 'session.cancelled',
    title: 'Rahul Patel cancelled Pharmacology',
    body: 'Thu 5 Nov, 7:00 PM. Cancelled 5 hours before.',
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

/**
 * Scheduled reminders and digests, in the backend's default words (scheduled-notification-
 * catalogue.ts): finishing set-up, the exam countdown, study days, exam requests, new people
 * and exams, and the weekly summary. No person: StudiPod sends them.
 */
const SCHEDULED_SEEDS: readonly Seed[] = [
  {
    type: 'account.weekly-summary',
    title: 'Your week on StudiPod',
    body: '2 sessions this week, 1 new partner, 3 unread conversations and 41 days to Final FRCA.',
    href: '/home',
    isUnread: true,
    actor: null,
    agoMs: 5 * HOUR_MS,
  },
  {
    type: 'partner.new-on-exam',
    title: 'New people preparing for Final FRCA',
    body: '3 new people started preparing for Final FRCA. Say hello in Find partners.',
    href: '/partners',
    isUnread: true,
    actor: null,
    agoMs: 1 * DAY_MS + 4 * HOUR_MS,
  },
  {
    type: 'exam.countdown',
    title: '30 days until March 2027',
    body: 'Final FRCA is in March 2027. Plan your study sessions with your partners now.',
    href: '/my-exams/gb-final-frca',
    isUnread: false,
    actor: null,
    agoMs: 2 * DAY_MS + 3 * HOUR_MS,
  },
  {
    type: 'exam.new-in-directory',
    title: 'New in the Exam directory',
    body: 'Just added for your country: Primary FRCA and 1 more exam. See who’s preparing.',
    href: '/exams',
    isUnread: false,
    actor: null,
    agoMs: 3 * DAY_MS + 5 * HOUR_MS,
  },
  {
    type: 'exam.request-added',
    title: 'MRCS Part A is on StudiPod',
    body: 'We added MRCS Part A, the exam you asked for. Find partners preparing for it.',
    href: '/my-exams',
    isUnread: false,
    actor: null,
    agoMs: 5 * DAY_MS,
  },
  {
    type: 'account.availability-nudge',
    title: 'Add your study days',
    body: 'Partners find you by when you’re free. Add the days and times you can study.',
    href: '/availability',
    isUnread: false,
    actor: null,
    agoMs: 6 * DAY_MS,
  },
  {
    type: 'exam.tomorrow',
    title: 'Your exam month starts tomorrow',
    body: 'Final FRCA is this month. Keep going, Chiamaka: you’re nearly there.',
    href: '/my-exams/gb-final-frca',
    isUnread: false,
    actor: null,
    agoMs: 7 * DAY_MS,
  },
  {
    type: 'exam.request-declined',
    title: 'About your exam request',
    body: 'We couldn’t add USMLE Step 3 for now. We emailed you the details.',
    href: '/exams',
    isUnread: false,
    actor: null,
    agoMs: 10 * DAY_MS,
  },
  {
    type: 'account.finish-setup',
    title: 'Finish setting up StudiPod',
    body: 'You’re a few steps from meeting study partners, Chiamaka. Pick up where you left off.',
    href: '/onboarding/exam-days',
    isUnread: false,
    actor: null,
    agoMs: 15 * DAY_MS,
  },
];

/**
 * Things people do: study group changes, mentions, reactions, a partner waiting in the room
 * and a partner request about to expire, in the backend's default words
 * (event-notification-catalogue.ts). Grouped ones name the latest person and how many others.
 */
const EVENT_SEEDS: readonly Seed[] = [
  {
    type: 'session.partner-waiting',
    title: 'Sarah Kelly is waiting for you',
    body: 'Pharmacology practice has started and Sarah Kelly is in the room. Join now.',
    href: '/sessions/s-sarah-pharmacology',
    isUnread: true,
    actor: SARAH,
    agoMs: 3 * MINUTE_MS,
  },
  {
    type: 'group.mention',
    title: 'Chidi Okafor mentioned you in ICM viva practice',
    body: '@Chiamaka Eze can you share the airway notes before Thursday?',
    href: '/messages/c-group-icm',
    isUnread: true,
    actor: CHIDI,
    agoMs: 25 * MINUTE_MS,
  },
  {
    type: 'message.reaction',
    title: 'Maya Thompson and 1 other reacted to your message',
    body: '👍 Shall we go through receptors next?',
    href: '/messages/c-maya',
    isUnread: true,
    actor: MAYA,
    agoMs: 50 * MINUTE_MS,
  },
  {
    type: 'group.member-joined',
    title: 'New member in Final FRCA, Sep 2027',
    body: 'Amara Nwosu and 2 others joined Final FRCA, Sep 2027.',
    href: '/groups/g-final-frca-sep-2027',
    isUnread: true,
    actor: AMARA,
    agoMs: 90 * MINUTE_MS,
  },
  {
    type: 'partner.request-expiring',
    title: 'Partner request expires soon',
    body: 'Rahul Patel’s request expires tomorrow. Accept or decline it in Find partners.',
    href: '/partners?tab=requests',
    isUnread: true,
    actor: RAHUL,
    agoMs: 6 * HOUR_MS,
  },
  {
    type: 'group.made-moderator',
    title: 'You’re a moderator now',
    body: 'You’re now a moderator of ICM viva practice. You can invite people and remove members.',
    href: '/groups/g-icm-viva',
    isUnread: false,
    actor: null,
    agoMs: 1 * DAY_MS + 8 * HOUR_MS,
  },
  {
    type: 'group.made-owner',
    title: 'You own a study group now',
    body: 'You’re now the admin of Pharmacology circle. You can edit it, choose moderators and invite people.',
    href: '/groups/g-pharmacology-circle',
    isUnread: false,
    actor: null,
    agoMs: 4 * DAY_MS,
  },
  {
    type: 'group.no-longer-moderator',
    title: 'You’re no longer a moderator',
    body: 'You’re a member of Night shift revision again. Invitations you sent were withdrawn.',
    href: '/groups/g-night-shift',
    isUnread: false,
    actor: null,
    agoMs: 6 * DAY_MS + 2 * HOUR_MS,
  },
  {
    type: 'group.removed',
    title: 'Removed from a study group',
    body: 'You were removed from Anatomy revision. You can still join other groups.',
    href: '/groups',
    isUnread: false,
    actor: null,
    agoMs: 9 * DAY_MS + 3 * HOUR_MS,
  },
  {
    type: 'group.deleted',
    title: 'Study group deleted',
    body: 'Pharmacology sprint was deleted and its chat is closed.',
    href: '/groups',
    isUnread: false,
    actor: null,
    agoMs: 11 * DAY_MS,
  },
];

/**
 * Feed activity (design 20B · Feed, "Notifications (feed activity)"): comments, likes, a new
 * follower (Follow sends a partner request), a reply, a mention and a removed post. Each
 * opens the post, the person's profile or why the post was removed.
 */
const FEED_SEEDS: readonly Seed[] = [
  {
    type: 'feed.comment',
    title: 'Chidi Okafor commented on your post',
    body: '“Brilliant, saving this for Thursday.”',
    href: '/feed/posts/post-me-notes?comment=c1',
    isUnread: true,
    actor: CHIDI,
    agoMs: 12 * MINUTE_MS,
  },
  {
    type: 'feed.like',
    title: 'Sarah Kelly and 11 others liked your post',
    body: 'Your oxygen cascade notes',
    href: '/feed/posts/post-me-notes',
    isUnread: true,
    actor: SARAH,
    agoMs: 60 * MINUTE_MS,
  },
  {
    type: 'feed.comment-like',
    title: 'Chidi Okafor liked your comment',
    body: '“The second diagram is the one to learn.”',
    href: '/feed/posts/post-ben-heart?comment=c1',
    isUnread: true,
    actor: CHIDI,
    agoMs: 2 * HOUR_MS,
  },
  {
    type: 'feed.follow',
    title: 'Ifeoma Nwosu started following you',
    body: 'Tap to see their profile',
    href: '/people/ifeoma-nwosu',
    isUnread: true,
    actor: person('u-ifeoma', 'Ifeoma Nwosu'),
    agoMs: 3 * HOUR_MS,
  },
  {
    type: 'feed.mention',
    title: 'Tunde Bakare mentioned you in a comment',
    body: '“Have a look at this summary before Sunday.”',
    href: '/feed/posts/post-chidi-ultrasound',
    isUnread: false,
    actor: person('u-tunde', 'Tunde Bakare'),
    agoMs: 4 * HOUR_MS,
  },
  {
    type: 'feed.reply',
    title: 'Rahul Patel replied to your comment',
    body: '“Same, the diagram helped me too.”',
    href: '/feed/posts/post-ben-heart?comment=c2',
    isUnread: false,
    actor: RAHUL,
    agoMs: 5 * HOUR_MS,
  },
  {
    type: 'feed.post-removed',
    title: 'Your post was removed',
    body: 'An admin removed it. Tap to see why.',
    href: '/feed?preview=removed',
    isUnread: false,
    actor: null,
    agoMs: 3 * DAY_MS + 5 * HOUR_MS,
  },
];

/** Older weekly reminders, so "Show older notifications" has more to load. */
function olderReminders(count: number): Seed[] {
  return Array.from({ length: count }, (_, index) => ({
    type: 'session.reminder',
    title: 'Reminder: Physiology practice with Maya Thompson',
    body: 'Today at 7:00 PM. The room opens at 6:50 PM.',
    href: '/sessions',
    isUnread: false,
    actor: null,
    agoMs: (16 + index * 2) * DAY_MS,
  }));
}

export function sampleNotifications(now = Date.now()): NotificationView[] {
  // Newest first; a stable sort keeps the order of seeds with the same age.
  return [...SEEDS, ...SCHEDULED_SEEDS, ...EVENT_SEEDS, ...FEED_SEEDS, ...olderReminders(16)]
    .sort((a, b) => a.agoMs - b.agoMs)
    .map(({ agoMs, ...seed }, index) => ({
      ...seed,
      id: `n-${index + 1}`,
      createdAt: new Date(now - agoMs).toISOString(),
    }));
}

function defaultPreferences(): NotificationPreferences {
  return {
    groups: PREFERENCE_GROUPS.map((group) => ({
      group,
      // Messages start without email; Feed activity is never emailed.
      // Resources start without email too.
      email: group !== 'messages' && group !== 'feed' && group !== 'resources',
      push: true,
      canChange: group !== 'account',
    })),
    quietHours: { start: '22:00', end: '07:00' },
    push: { isAvailable: true, publicKey: MOCK_PUSH_PUBLIC_KEY },
    // The default reminder rules: 24 hours and 1 hour before, and when the room opens.
    reminderTimes: [...MOCK_REMINDER_TIMES],
    availableReminderTimes: [...MOCK_REMINDER_TIMES],
    groupDigest: 'instant',
  };
}

/** Minutes before a session, as the default reminder rules send them. */
export const MOCK_REMINDER_TIMES = [1440, 60, 10] as const;

/** The API refuses a lead time it doesn't offer, or the same one twice. */
function checkReminderTimes(preferences: NotificationPreferences, change: PreferencesChange) {
  const times = change.reminderTimes;
  if (times === undefined) return;
  const isOffered = times.every((minutes) => preferences.availableReminderTimes.includes(minutes));
  if (isOffered && new Set(times).size === times.length) return;
  throw new ApiError({
    status: 400,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Some fields are missing or invalid.',
    fieldErrors: [{ field: 'reminderTimes', issue: 'not_offered' }],
  });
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
    reminderTimes:
      change.reminderTimes === undefined
        ? preferences.reminderTimes
        : preferences.availableReminderTimes.filter((minutes) =>
            change.reminderTimes?.includes(minutes),
          ),
    groupDigest: change.groupDigest ?? preferences.groupDigest,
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
      try {
        checkReminderTimes(preferences, change);
      } catch (error: unknown) {
        return new Promise<NotificationPreferences>((_resolve, reject) =>
          setTimeout(() => reject(error), MOCK_DELAY_MS),
        );
      }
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
