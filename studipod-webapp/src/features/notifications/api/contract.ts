/**
 * Notifications API (studipod-backend `/v1/notifications`): the in-app notifications behind
 * the bell, and how each group of messages reaches you (email, push, quiet hours).
 * Every time is an ISO 8601 UTC string.
 */

/**
 * In-app notification types from the backend catalogue (`notification-catalogue.ts`). The
 * API may add more: an unknown type still shows, with a plain bell.
 */
export const NOTIFICATION_TYPES = [
  'message.received',
  'session.requested',
  'session.accepted',
  'session.declined',
  'session.moved',
  'session.cancelled',
  'session.reminder',
  'session.room-open',
  'moderation.notice',
  'moderation.report-reviewed',
  'moderation.appeal-answered',
  'group.message',
  'group.invited',
  'group.suspended',
  'group.restored',
  'partner.request-received',
  'partner.request-accepted',
  'account.announcement',
  // Scheduled reminders and digests (backend scheduled-notification-catalogue.ts).
  'account.finish-setup',
  'exam.countdown',
  'exam.tomorrow',
  'exam.request-added',
  'exam.request-declined',
  'account.availability-nudge',
  'partner.new-on-exam',
  'exam.new-in-directory',
  'account.weekly-summary',
  // Things people do (backend event-notification-catalogue.ts).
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
  // Feed activity: likes, comments and replies on your posts, reels and comments. They open
  // the post (`/feed/posts/<id>`) or the reel (`/feed/reels?reel=<id>`); notices about a
  // comment add `comment=<commentId>` so the page scrolls to it.
  'feed.like',
  'feed.comment',
  'feed.reply',
  'feed.comment-like',
  // Support answered a ticket: opens the ticket's conversation (`/help/contact/tickets/<id>`).
  'support.reply',
  // Calendar sync stopped (access removed or expired): opens Settings › Connected accounts.
  'calendar.sync-stopped',
  // Billing: a failed renewal and a plan that ended open Plan & billing; a receipt opens
  // its invoice (`/settings/plan-and-billing/invoices/<id>`).
  'billing.payment-failed',
  'billing.receipt',
  'billing.subscription-ended',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationActor = {
  id: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
};

export type NotificationView = {
  id: string;
  /** One of NOTIFICATION_TYPES, or a newer type this app doesn't know yet. */
  type: string;
  title: string;
  body: string;
  /** A webapp path, e.g. `/messages/<id>` or `/sessions?tab=requests`. */
  href: string;
  isUnread: boolean;
  createdAt: string;
  actor: NotificationActor | null;
};

export type NotificationsPage = {
  items: NotificationView[];
  nextCursor: string | null;
  unreadCount: number;
};

export const NOTIFICATIONS_PAGE_SIZE = 20;

/**
 * Groups of messages a candidate can choose channels for, in the order the API sends them.
 * `partners`: someone asks to be your partner or accepts your request. `announcements`: news
 * from the StudiPod team (always shown in the app).
 */
export const PREFERENCE_GROUPS = [
  'messages',
  /** Study group invitations, roles, new members, removal and deletion. */
  'groups',
  'sessions',
  'partners',
  'reminders',
  'announcements',
  'account',
  /** New people on your exam, new exams, the weekly summary and exam requests. */
  'updates',
  /** Likes, comments and replies on your posts, reels and comments (in-app and push). */
  'feed',
  /** New StudiPod team resources for your exams in the Resource library (email off at first). */
  'resources',
  /** Video minutes, plan changes, receipts and failed payments (once billing exists). */
  'billing',
] as const;
export type PreferenceGroup = (typeof PREFERENCE_GROUPS)[number];

export type GroupPreference = {
  group: PreferenceGroup;
  email: boolean;
  push: boolean;
  /** False for messages that are always sent (account). In-app is always on for every group. */
  canChange: boolean;
};

/** "HH:mm" in the candidate's own time zone. */
export type QuietHours = { start: string; end: string };

/**
 * How group update emails arrive: one by one, or collected into one email daily at 08:00
 * (local time) or weekly on Monday at 08:00. In-app and push always come at once.
 */
export const GROUP_DIGESTS = ['instant', 'daily', 'weekly'] as const;
export type GroupDigest = (typeof GROUP_DIGESTS)[number];

export type NotificationPreferences = {
  groups: GroupPreference[];
  quietHours: QuietHours | null;
  /** Whether the API can send push at all, and the public key browsers subscribe with. */
  push: { isAvailable: boolean; publicKey: string | null };
  /**
   * Minutes before a booked session the candidate gets a reminder, largest first. Always
   * some of `availableReminderTimes`; empty means no session reminders.
   */
  reminderTimes: number[];
  /**
   * Lead times StudiPod's reminder rules send now, largest first (usually 1440, 60 and 10;
   * 10 is "the room is open"). Empty when StudiPod sends no session reminders.
   */
  availableReminderTimes: number[];
  groupDigest: GroupDigest;
};

export type PreferencesChange = {
  groups?: { group: PreferenceGroup; email?: boolean; push?: boolean }[];
  quietHours?: QuietHours | null;
  /** The whole set kept, each one of `availableReminderTimes`; empty turns them all off. */
  reminderTimes?: number[];
  groupDigest?: GroupDigest;
};

/** A browser's push subscription (`PushSubscription.toJSON()`). */
export type PushSubscriptionBody = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

/** What "Clear all" removed, and how many are still unread (newer ones it kept). */
export type ClearResult = { deleted: number; unreadCount: number };

export const NOTIFICATIONS_ERROR_CODES = {
  pushUnavailable: 'notifications.push_unavailable',
  /** Not theirs, or already deleted: the app treats it as deleted. */
  notFound: 'notifications.not_found',
  validationFailed: 'common.validation_failed',
  /** Client-side: this build has no API. */
  unavailable: 'notifications.unavailable',
} as const;

export type NotificationsApi = {
  list: (options?: { cursor?: string | null; limit?: number }) => Promise<NotificationsPage>;
  unreadCount: () => Promise<number>;
  /** Marks these notifications read; without ids, every one. */
  markRead: (ids?: readonly string[]) => Promise<void>;
  /**
   * Deletes one notification; one that is already gone counts as deleted. `keepalive`: the
   * page is closing or being hidden, so the request must outlive it.
   */
  remove: (id: string, options?: { keepalive?: boolean }) => Promise<void>;
  /**
   * Deletes every notification (read and unread) created at or before `upTo`, an ISO time:
   * the newest one on screen, so one arriving meanwhile is kept. Without it, every one.
   */
  clear: (options?: { upTo?: string }) => Promise<ClearResult>;
  preferences: () => Promise<NotificationPreferences>;
  updatePreferences: (change: PreferencesChange) => Promise<NotificationPreferences>;
  subscribePush: (subscription: PushSubscriptionBody) => Promise<{ id: string }>;
  unsubscribePush: (endpoint: string) => Promise<void>;
  /**
   * Sends "StudiPod test notification" to this browser (`endpoint`), or to every browser of
   * the account without one. Resolves how many browsers it was sent to.
   */
  sendTestPush: (endpoint?: string) => Promise<{ sent: number }>;
};
