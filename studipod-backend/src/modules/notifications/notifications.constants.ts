// Notifications: groups, channels, statuses, reason codes, error codes and limits.
// Shared by the candidate routes, the admin routes and the worker.

export const NOTIFICATION_GROUPS = [
  'messages',
  /** Study group membership: invitations, roles, new members, removal and deletion. */
  'groups',
  'sessions',
  'partners',
  'reminders',
  'announcements',
  'account',
  /** Updates for you: new people on your exam, new exams, the weekly summary, exam requests. */
  'updates',
  /** Feed activity: likes, comments and replies on your posts, reels and comments. */
  'feed',
  /** New StudiPod team resources in the Resource library for your exams. Email off by default. */
  'resources',
  /**
   * Plan and payments: video minutes running low, renewals, plan changes, receipts and failed
   * payments. Nothing is sent in it until billing exists; a choice saved now applies then.
   */
  'billing',
] as const;
export type NotificationGroup = (typeof NOTIFICATION_GROUPS)[number];

export const NOTIFICATION_CHANNELS = ['email', 'push', 'inApp'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/** Channels whose words live in a notification template (email words live in Email templates). */
export const TEMPLATE_CHANNELS = ['push', 'inApp'] as const;
export type TemplateChannel = (typeof TEMPLATE_CHANNELS)[number];

export const DELIVERY_STATUSES = ['sending', 'delivered', 'skipped', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/** Why a delivery was skipped, delayed or failed (the delivery log shows these). */
export const DELIVERY_REASONS = [
  'turned-off-by-person',
  'turned-off-by-admin',
  'quiet-hours',
  'no-device',
  'not-set-up',
  'safety-only',
  'deletion-only',
  'provider-error',
  'invalid-address',
  'expired-subscription',
  'not-resendable',
  /** Held for the person's daily or weekly study group digest email. */
  'in-digest',
] as const;
export type DeliveryReason = (typeof DELIVERY_REASONS)[number];

export const NOTIFICATIONS_ERROR_CODES = {
  pushUnavailable: 'notifications.push_unavailable',
  unknownField: 'notifications.unknown_field',
  tooLong: 'notifications.too_long',
  alwaysOn: 'notifications.always_on',
  testEmailOnly: 'notifications.test_email_only',
  notResendable: 'notifications.not_resendable',
  reminderOrder: 'notifications.reminder_order',
  notFound: 'notifications.not_found',
  announcementTooSoon: 'notifications.announcement_too_soon',
  announcementTimeTaken: 'notifications.announcement_time_taken',
  scheduleOutOfRange: 'notifications.schedule_out_of_range',
  unknownAudience: 'notifications.unknown_audience',
  notCancellable: 'notifications.announcement_not_cancellable',
} as const;

export const NOTIFICATIONS_AUDIT = {
  templatePublished: 'admin.notifications.template_published',
  turnedOff: 'admin.notifications.turned_off',
  turnedOn: 'admin.notifications.turned_on',
  testSent: 'admin.notifications.test_sent',
  sentAgain: 'admin.notifications.sent_again',
  rulesUpdated: 'admin.notifications.rules_updated',
  announcementCodeSent: 'admin.notifications.announcement_code_sent',
  announcementCodeFailed: 'admin.notifications.announcement_code_failed',
  announcementSent: 'admin.notifications.announcement_sent',
  announcementScheduled: 'admin.notifications.announcement_scheduled',
  announcementCancelled: 'admin.notifications.announcement_cancelled',
  /** The worker started a scheduled announcement (no administrator acting). */
  announcementStarted: 'admin.notifications.announcement_started',
} as const;

export const NOTIFICATION_RULES = {
  defaultPageSize: 20,
  maxPageSize: 50,
  adminDefaultPageSize: 20,
  adminMaxPageSize: 100,
  searchMaxLength: 100,
  reasonMin: 3,
  reasonMax: 500,
  /** Push and in-app previews of a message: at most this many characters. */
  messagePreviewMax: 80,
  /** A message email waits this long and is sent only if still unread. */
  messageEmailDelayMs: 15 * 60_000,
  /** The room opens this long before the session (from Video). */
  roomOpenBeforeMs: 10 * 60_000,
  /** A push delayed by quiet hours is dropped when it would arrive later than this. */
  quietHoursExpiryMs: 12 * 3_600_000,
  deliveryRetentionDays: 30,
  notificationRetentionDays: 90,
  maxReadIds: 100,
  maxPushSubscriptionsPerUser: 10,
  /** Admin announcements: one every 10 minutes, across all administrators. */
  announcementIntervalMs: 10 * 60_000,
  /** Announcement words match the push limits, so the lock screen shows all of them. */
  announcementTitleMax: 50,
  announcementBodyMax: 120,
  /** People per announcement job in the worker. */
  announcementBatchSize: 500,
  /** A scheduled announcement goes at least 10 minutes and at most 30 days ahead. */
  announcementScheduleMinLeadMs: 10 * 60_000,
  announcementScheduleMaxAheadMs: 30 * 86_400_000,
  /** Countries and exams an announcement's audience may list. */
  announcementAudienceMaxItems: 20,
  /** New members and reactions: one notice (and one push) per group or message per hour. */
  groupedNoticeWindowMs: 60 * 60_000,
  /** "Your partner is waiting": this long after the start (or their join, when later). */
  partnerWaitingAfterMs: 2 * 60_000,
  /** A pending partner request is reminded this long before it expires. */
  requestExpiryReminderMs: 24 * 3_600_000,
  /** No expiry reminder in a request's first 12 hours (short expiry settings). */
  requestExpiryMinAgeMs: 12 * 3_600_000,
} as const;

/** Push and in-app limits for a title and a body, in characters. */
export const TEMPLATE_LIMITS: Readonly<
  Record<TemplateChannel, { readonly title: number; readonly body: number }>
> = {
  push: { title: 50, body: 120 },
  inApp: { title: 60, body: 140 },
};

/** "msg_" and the last 6 hex digits of a delivery id. */
export function deliveryShortId(id: string): string {
  return `msg_${id.replace(/-/g, '').slice(-6).toLowerCase()}`;
}
