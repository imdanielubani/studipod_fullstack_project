// Socket.IO namespaces, rooms and event payloads shared by the gateway, the API and the
// worker (and copied by the webapp and the admin dashboard). Events are delivery hints:
// payloads carry ids only and clients re-sync over REST.

export const NAMESPACES = {
  chat: '/chat',
  notifications: '/notifications',
  admin: '/admin',
} as const;
export type Namespace = (typeof NAMESPACES)[keyof typeof NAMESPACES];

export const ROOMS = {
  user: (userId: string) => `user:${userId}`,
  admin: (adminId: string) => `admin:${adminId}`,
  adminBroadcast: 'admin:broadcast',
  /** Admins holding moderation.manage or moderation.messages. */
  adminModeration: 'admin:moderation',
  /** Admins holding notifications.view (a subset of admin:broadcast). */
  adminNotifications: 'admin:notifications',
  /** Admins holding groups.view. */
  adminGroups: 'admin:groups',
  /** Admins holding tickets.view. */
  adminSupport: 'admin:support',
  /** Admins holding feed.view. */
  adminFeed: 'admin:feed',
} as const;

/** `support:summary` on /admin: tickets waiting for a first reply (the Support badge). */
export interface SupportSummaryPayload {
  readonly waitingFirstReply: number;
}

/** `feed:summary` on /admin: reported feed items waiting for an admin (the Feed badge). */
export interface FeedSummaryPayload {
  readonly waiting: number;
}

export interface MessageEventPayload {
  readonly conversationId: string;
  readonly messageId: string;
}

export interface ConversationEventPayload {
  readonly conversationId: string;
}

/** Someone's online status changed (or what this person may see of it): reload the list. */
export interface PresenceEventPayload {
  readonly userId: string;
}

/** The other person is typing in this conversation; shown for a few seconds. */
export interface TypingEventPayload {
  readonly conversationId: string;
}

export interface NotificationCreatedPayload {
  readonly id: string;
  readonly unreadCount: number;
}

export interface NotificationReadPayload {
  readonly unreadCount: number;
}

/** Notifications deleted: these ids, or (null) every one up to a moment ("Clear all"). */
export interface NotificationDeletedPayload {
  readonly ids: readonly string[] | null;
  readonly unreadCount: number;
}

export interface SessionEventPayload {
  readonly sessionId: string;
}

export type StandingEventPayload = Record<string, never>;

export interface ModerationSummaryPayload {
  readonly open: number;
}

export interface NotificationFailedPayload {
  readonly deliveryId: string;
}

/** Group reports still open, across every group (the Groups badge). */
export interface GroupsSummaryPayload {
  readonly openReports: number;
}

/** A new notice in an administrator's header bell, with their unread count. */
export interface AdminNotificationCreatedPayload {
  readonly id: string;
  readonly unreadCount: number;
}

/** The administrator read notices in another tab: the bell's unread count now. */
export interface AdminNotificationReadPayload {
  readonly unreadCount: number;
}

/** Every server-to-client event, by namespace. */
export interface ChatEvents {
  'message:created': MessageEventPayload;
  'message:updated': MessageEventPayload;
  'conversation:updated': ConversationEventPayload;
  'presence:updated': PresenceEventPayload;
  typing: TypingEventPayload;
}

/** The one event a client sends: "I'm typing in this conversation" (at most every 2 s). */
export const CLIENT_TYPING_EVENT = 'typing';
export const TYPING_MIN_INTERVAL_MS = 2_000;

export interface NotificationEvents {
  'notification:created': NotificationCreatedPayload;
  'notification:read': NotificationReadPayload;
  'notification:deleted': NotificationDeletedPayload;
  'session:updated': SessionEventPayload;
  'standing:updated': StandingEventPayload;
}

export interface AdminEvents {
  'moderation:summary': ModerationSummaryPayload;
  'notifications:failed': NotificationFailedPayload;
  'groups:summary': GroupsSummaryPayload;
  'support:summary': SupportSummaryPayload;
  'feed:summary': FeedSummaryPayload;
  /** To the administrator's own room (admin:<id>). */
  'admin-notifications:new': AdminNotificationCreatedPayload;
  'admin-notifications:read': AdminNotificationReadPayload;
}

/** The message a bad or expired token gets as connect_error. */
export const UNAUTHORIZED = 'unauthorized';

/** Valkey set of a candidate's connected /chat sockets (used only for delivery ticks). */
export const onlineKey = (userId: string): string => `ws:online:${userId}`;
/** The online set expires unless the gateway refreshes it. */
export const ONLINE_TTL_SECONDS = 90;
export const ONLINE_HEARTBEAT_MS = 30_000;
/** A socket is disconnected this long after its access token expires. */
export const TOKEN_GRACE_MS = 60_000;
