import { z } from 'zod';

/**
 * Notifications › Templates (email, push and in-app messages), Delivery log, Reminder
 * rules and Announcements. Implemented in studipod-backend under /api/v1/admin/notifications.
 * Reading needs notifications.view; publishing, turning messages off or on, sending a
 * test, sending again and changing rules need notifications.manage; sending or scheduling
 * an announcement (to everyone, or by home country, exam and verified email) needs
 * notifications.announce and an emailed code, and cancelling a scheduled one needs
 * notifications.announce. Email wording keeps
 * using the email template editor (/admin/email-templates). The delivery log keeps that
 * a message was sent for 30 days, never what it said.
 */
const enc = encodeURIComponent;

export const CHANNELS = ['email', 'push', 'inApp'] as const;
export type Channel = (typeof CHANNELS)[number];

/** Push and in-app messages are written here; email has its own editor. */
export const EDITABLE_CHANNELS = ['push', 'inApp'] as const;
export type EditableChannel = (typeof EDITABLE_CHANNELS)[number];

export const GROUPS = [
  'messages',
  /** Study groups: invitations, roles, new members, removal and deletion. */
  'groups',
  'sessions',
  'partners',
  'reminders',
  'announcements',
  'account',
  /** Updates: new people on your exam, new exams, the weekly summary, exam requests. */
  'updates',
  /** Feed activity: likes, comments and replies on a candidate's posts, reels and comments. */
  'feed',
  /** Resource library: new resources for a candidate's exam. */
  'resources',
] as const;
export type NotificationGroup = (typeof GROUPS)[number];

export const DELIVERY_STATUSES = ['sending', 'delivered', 'skipped', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const DELIVERY_TABS = ['all', 'failed'] as const;
export type DeliveryTab = (typeof DELIVERY_TABS)[number];

export const REASON_CODES = [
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
  'in-digest',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const FIRST_BEFORE = ['48h', '24h', '12h', '6h'] as const;
export type FirstBefore = (typeof FIRST_BEFORE)[number];
export const SECOND_BEFORE = ['2h', '1h', '30m'] as const;
export type SecondBefore = (typeof SECOND_BEFORE)[number];

export const REMINDER_RULE_KEYS = ['session', 'billing', 'inactivity', 'setup', 'digests'] as const;
export type ReminderRuleKey = (typeof REMINDER_RULE_KEYS)[number];

export const TEMPLATES_PAGE_SIZE = 8;
export const DELIVERIES_PAGE_SIZE = 8;
export const ANNOUNCEMENTS_PAGE_SIZE = 20;

export const ANNOUNCEMENT_STATUSES = [
  'scheduled',
  'queued',
  'sending',
  'sent',
  'failed',
  'cancelled',
] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

/** Announcements use the push limits, so the words are never cut on a lock screen. */
export const ANNOUNCEMENT_LIMITS = {
  title: 50,
  body: 120,
  codeLength: 6,
  /** Countries, and exams, one audience may list. */
  audienceItems: 20,
} as const;

/** Two announcements can't start within 10 minutes of each other. */
export const ANNOUNCEMENT_GAP_MS = 10 * 60_000;
/** A scheduled announcement goes at least 10 minutes and at most 30 days ahead. */
export const SCHEDULE_LIMITS = { minLeadMs: 10 * 60_000, maxAheadMs: 30 * 86_400_000 } as const;

/** The settings push needs on both the API and the worker. Names only, never values. */
export const PUSH_SETTINGS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

/** Text limits the backend applies too. */
export const NOTIFICATION_LIMITS = {
  reasonMin: 5,
  reason: 500,
  search: 200,
  title: { push: 50, inApp: 60 },
  body: { push: 120, inApp: 140 },
} as const;

/** Error codes the notification screens branch on. */
export const NOTIFICATION_ERROR_CODES = {
  unknownField: 'notifications.unknown_field',
  tooLong: 'notifications.too_long',
  alwaysOn: 'notifications.always_on',
  testEmailOnly: 'notifications.test_email_only',
  notResendable: 'notifications.not_resendable',
  reminderOrder: 'notifications.reminder_order',
  validation: 'common.validation_failed',
  announcementTooSoon: 'notifications.announcement_too_soon',
  announcementTimeTaken: 'notifications.announcement_time_taken',
  scheduleOutOfRange: 'notifications.schedule_out_of_range',
  unknownAudience: 'notifications.unknown_audience',
  notCancellable: 'notifications.announcement_not_cancellable',
  notFound: 'notifications.not_found',
  queueUnavailable: 'notifications.queue_unavailable',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  accountLocked: 'ACCOUNT_LOCKED',
} as const;

export type TemplateListQuery = { channel: Channel; search: string; page: number };
export type DeliveryListQuery = {
  status: DeliveryTab;
  channel: Channel | 'all';
  search: string;
  page: number;
};

function paged(params: URLSearchParams, search: string, page: number, pageSize: number) {
  const term = search.trim();
  if (term) params.set('search', term);
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return params.toString();
}

const BASE = 'admin/notifications';
const templatePath = (channel: Channel, key: string) =>
  `${BASE}/templates/${enc(channel)}/${enc(key)}`;

export const NOTIFICATION_ENDPOINTS = {
  templates: (query: TemplateListQuery) =>
    `${BASE}/templates?${paged(
      new URLSearchParams({ channel: query.channel }),
      query.search,
      query.page,
      TEMPLATES_PAGE_SIZE,
    )}`,
  template: templatePath,
  turnOff: (channel: Channel, key: string) => `${templatePath(channel, key)}/turn-off`,
  turnOn: (channel: Channel, key: string) => `${templatePath(channel, key)}/turn-on`,
  test: (channel: Channel, key: string) => `${templatePath(channel, key)}/test`,
  deliveries: (query: DeliveryListQuery) => {
    const params = new URLSearchParams({ status: query.status });
    if (query.channel !== 'all') params.set('channel', query.channel);
    return `${BASE}/deliveries?${paged(params, query.search, query.page, DELIVERIES_PAGE_SIZE)}`;
  },
  delivery: (id: string) => `${BASE}/deliveries/${enc(id)}`,
  sendAgain: (id: string) => `${BASE}/deliveries/${enc(id)}/send-again`,
  reminderRules: `${BASE}/reminder-rules`,
  reminderRule: (key: ReminderRuleKey) => `${BASE}/reminder-rules/${enc(key)}`,
  announcements: (page: number) =>
    `${BASE}/announcements?${new URLSearchParams({
      page: String(page),
      pageSize: String(ANNOUNCEMENTS_PAGE_SIZE),
    }).toString()}`,
  startAnnouncement: `${BASE}/announcements`,
  resendAnnouncementCode: (challengeId: string) =>
    `${BASE}/announcements/${enc(challengeId)}/resend-code`,
  confirmAnnouncement: (challengeId: string) => `${BASE}/announcements/${enc(challengeId)}/confirm`,
  audienceOptions: `${BASE}/announcements/audience-options`,
  audienceCount: (filter: AudienceFilter) => {
    const params = new URLSearchParams();
    if (filter.countries.length > 0) params.set('countries', filter.countries.join(','));
    if (filter.exams.length > 0) params.set('exams', filter.exams.join(','));
    if (filter.verifiedOnly) params.set('verifiedOnly', 'true');
    const query = params.toString();
    return `${BASE}/announcements/audience-count${query ? `?${query}` : ''}`;
  },
  cancelAnnouncement: (id: string) => `${BASE}/announcements/${enc(id)}/cancel`,
} as const;

const iso = z.string();
const int = z.number().int().nonnegative();
const channelSchema = z.enum(CHANNELS);
const adminRefSchema = z.object({ id: z.string(), name: z.string() });
export type AdminRef = z.infer<typeof adminRefSchema>;

/** Groups the backend may add later still parse; the screens show them as written. */
const groupSchema = z.string();

export const templateRowSchema = z.object({
  key: z.string(),
  channel: channelSchema,
  name: z.string(),
  sentWhen: z.string(),
  group: groupSchema,
  sentLast7Days: int,
  updatedAt: iso.nullable(),
  updatedBy: adminRefSchema.nullable(),
  isEnabled: z.boolean(),
  isAlwaysOn: z.boolean(),
});
export type TemplateRow = z.infer<typeof templateRowSchema>;

export const templatePageSchema = z.object({
  items: z.array(templateRowSchema),
  total: int,
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  /** False when the API has no push keys: push messages are skipped as not set up. */
  pushAvailable: z.boolean().default(true),
});
export type TemplatePage = z.infer<typeof templatePageSchema>;

export const templateFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  example: z.string(),
});
export type TemplateField = z.infer<typeof templateFieldSchema>;

export const templateDetailSchema = z.object({
  key: z.string(),
  channel: z.enum(EDITABLE_CHANNELS),
  name: z.string(),
  sentWhen: z.string(),
  group: groupSchema,
  title: z.string(),
  body: z.string(),
  fields: z.array(templateFieldSchema),
  limits: z.object({ title: z.number().int().positive(), body: z.number().int().positive() }),
  isEnabled: z.boolean(),
  isAlwaysOn: z.boolean(),
  sentLast7Days: int,
  updatedAt: iso.nullable(),
  updatedBy: adminRefSchema.nullable(),
});
export type TemplateDetail = z.infer<typeof templateDetailSchema>;

export const testResultSchema = z.object({ sentTo: z.string() });
export type TestResult = z.infer<typeof testResultSchema>;

const personRefSchema = z.object({
  id: z.string(),
  shortId: z.string(),
  name: z.string(),
  /** Their profile photo; null (or left out by an older API) when they have none. */
  photoUrl: z.string().nullable().default(null),
});

export const deliveryRowSchema = z.object({
  id: z.string(),
  shortId: z.string(),
  key: z.string(),
  name: z.string(),
  channel: channelSchema,
  user: personRefSchema,
  status: z.enum(DELIVERY_STATUSES),
  /** Reason codes the backend may add later still parse and show as a plain sentence. */
  reason: z.string().nullable(),
  attempts: int,
  lastTriedAt: iso.nullable(),
  createdAt: iso,
  ref: z.record(z.string(), z.unknown()).nullable(),
  canSendAgain: z.boolean(),
});
export type DeliveryRow = z.infer<typeof deliveryRowSchema>;

export const deliveryPageSchema = z.object({
  items: z.array(deliveryRowSchema),
  total: int,
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  counts: z.object({ today: int, failedToday: int }),
});
export type DeliveryPage = z.infer<typeof deliveryPageSchema>;

export const deliveryDetailSchema = deliveryRowSchema.extend({ why: z.string() });
export type DeliveryDetail = z.infer<typeof deliveryDetailSchema>;

const changedSchema = z.object({
  updatedAt: iso.nullable(),
  updatedBy: adminRefSchema.nullable(),
});

export const sessionRuleSchema = z.object({
  firstBefore: z.enum(FIRST_BEFORE),
  secondBefore: z.enum(SECOND_BEFORE).nullable(),
  roomOpen: z.boolean(),
  missedSession: z.boolean(),
  ignoreQuietHours: z.boolean(),
  /** "Rate your session", 15 minutes after a completed session. Older responses leave it out. */
  rateSession: z.boolean().default(true),
});
export type SessionRule = z.infer<typeof sessionRuleSchema>;

export const inactivityRuleSchema = z.object({
  comeBack: z.boolean(),
  comeBackAfterDays: z.number().int().positive(),
  examDays: z.boolean(),
});
export type InactivityRule = z.infer<typeof inactivityRuleSchema>;

/** Billing does not exist yet: its stored defaults are shown read only. */
export const billingRuleSchema = z.looseObject({ isLive: z.boolean() });
export type BillingRule = z.infer<typeof billingRuleSchema>;

/** Getting started: finish setting up, the exam countdown and the availability nudge. */
export const setupRuleSchema = z.object({
  finishSetup: z.boolean(),
  /** First "finish setting up" reminder, hours after sign-up (12 to 72). */
  finishSetupFirstHours: z.number().int(),
  /** Second (last) one, days after sign-up (2 to 14), later than the first. */
  finishSetupSecondDays: z.number().int(),
  examCountdown: z.boolean(),
  availabilityNudge: z.boolean(),
  /** Days after finishing onboarding (1 to 14, then 2 to 30 and later than the first). */
  availabilityFirstDays: z.number().int(),
  availabilitySecondDays: z.number().int(),
  /** Day-based notices go from this local hour (7 to 12) until 9:00 PM. */
  sendAtHour: z.number().int(),
});
export type SetupRule = z.infer<typeof setupRuleSchema>;

/** Updates: new people on your exam, new exams in the directory and the weekly summary. */
export const digestsRuleSchema = z.object({
  newPeople: z.boolean(),
  newPeopleEmail: z.boolean(),
  newExams: z.boolean(),
  newExamsPush: z.boolean(),
  weeklySummary: z.boolean(),
  weeklySummaryPush: z.boolean(),
});
export type DigestsRule = z.infer<typeof digestsRuleSchema>;

export const SETUP_RULE_DEFAULTS: SetupRule = {
  finishSetup: true,
  finishSetupFirstHours: 24,
  finishSetupSecondDays: 3,
  examCountdown: true,
  availabilityNudge: true,
  availabilityFirstDays: 2,
  availabilitySecondDays: 7,
  sendAtHour: 9,
};

export const DIGESTS_RULE_DEFAULTS: DigestsRule = {
  newPeople: true,
  newPeopleEmail: false,
  newExams: true,
  newExamsPush: false,
  weeklySummary: true,
  weeklySummaryPush: false,
};

/** The ranges the backend accepts for the getting started timings. */
export const SETUP_RANGES = {
  finishSetupFirstHours: { min: 12, max: 72 },
  finishSetupSecondDays: { min: 2, max: 14 },
  availabilityFirstDays: { min: 1, max: 14 },
  availabilitySecondDays: { min: 2, max: 30 },
  sendAtHour: { min: 7, max: 12 },
} as const;

const NEVER_CHANGED = { updatedAt: null, updatedBy: null };

export const reminderRulesSchema = z.object({
  session: sessionRuleSchema.extend(changedSchema.shape),
  inactivity: inactivityRuleSchema.extend(changedSchema.shape),
  billing: billingRuleSchema,
  /** Older responses leave the new rules out: their defaults apply. */
  setup: setupRuleSchema
    .extend(changedSchema.shape)
    .default({ ...SETUP_RULE_DEFAULTS, ...NEVER_CHANGED }),
  digests: digestsRuleSchema
    .extend(changedSchema.shape)
    .default({ ...DIGESTS_RULE_DEFAULTS, ...NEVER_CHANGED }),
});
export type ReminderRules = z.infer<typeof reminderRulesSchema>;

const channelCountsSchema = z.object({ delivered: int, skipped: int, failed: int });
export type ChannelCounts = z.infer<typeof channelCountsSchema>;

const audienceOptionSchema = z.object({ value: z.string(), label: z.string() });
export type AudienceOption = z.infer<typeof audienceOptionSchema>;

/** Who an announcement goes to. Empty lists: any country, any exam. */
export type AudienceFilter = {
  countries: ReadonlyArray<string>;
  exams: ReadonlyArray<string>;
  verifiedOnly: boolean;
};

export const EVERYONE: AudienceFilter = { countries: [], exams: [], verifiedOnly: false };

/** A sent or scheduled announcement's audience, with names. */
export const announcementAudienceSchema = z.object({
  countries: z.array(audienceOptionSchema),
  exams: z.array(audienceOptionSchema),
  verifiedOnly: z.boolean(),
});
export type AnnouncementAudience = z.infer<typeof announcementAudienceSchema>;

export const audienceOptionsSchema = z.object({
  countries: z.array(audienceOptionSchema),
  exams: z.array(audienceOptionSchema),
});
export type AudienceOptions = z.infer<typeof audienceOptionsSchema>;

export const audienceCountSchema = z.object({ count: int });

export const announcementSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  push: z.boolean(),
  email: z.boolean(),
  status: z.enum(ANNOUNCEMENT_STATUSES),
  audience: announcementAudienceSchema,
  createdAt: iso,
  /** The chosen time of a scheduled announcement; null when sent straight away. */
  scheduledAt: iso.nullable(),
  /** When sending started; null while scheduled. */
  startedAt: iso.nullable(),
  /** When sending finished; null while it is scheduled, queued or sending. */
  sentAt: iso.nullable(),
  cancelledAt: iso.nullable(),
  createdBy: adminRefSchema.nullable(),
  cancelledBy: adminRefSchema.nullable(),
  /** In-app notices created; push and email from the 30-day delivery log. */
  counts: z.object({ inApp: int, push: channelCountsSchema, email: channelCountsSchema }),
});
export type Announcement = z.infer<typeof announcementSchema>;

export const announcementPageSchema = z.object({
  items: z.array(announcementSchema),
  total: int,
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  /** Every active candidate (an announcement to everyone reaches this many now). */
  audience: int,
  pushAvailable: z.boolean(),
  /** When an announcement may be sent now (10 minutes from any other); null for now. */
  nextAllowedAt: iso.nullable(),
});
export type AnnouncementPage = z.infer<typeof announcementPageSchema>;

export type AnnouncementInput = {
  title: string;
  body: string;
  push: boolean;
  email: boolean;
  audience: AudienceFilter;
  /** ISO time to send at; null sends once the code is confirmed. */
  scheduledAt: string | null;
};

export const announcementChallengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type AnnouncementChallenge = z.infer<typeof announcementChallengeSchema>;

export type RuleSettings = {
  session: SessionRule;
  inactivity: InactivityRule;
  setup: SetupRule;
  digests: DigestsRule;
};
export type EditableRuleKey = keyof RuleSettings;

export interface NotificationApi {
  listTemplates(query: TemplateListQuery): Promise<TemplatePage>;
  getTemplate(channel: EditableChannel, key: string): Promise<TemplateDetail>;
  publishTemplate(
    channel: EditableChannel,
    key: string,
    input: { title: string; body: string; reason: string },
  ): Promise<TemplateDetail>;
  turnOff(channel: Channel, key: string, reason: string): Promise<void>;
  turnOn(channel: Channel, key: string, reason?: string): Promise<void>;
  sendTest(channel: Channel, key: string): Promise<TestResult>;
  listDeliveries(query: DeliveryListQuery): Promise<DeliveryPage>;
  getDelivery(id: string): Promise<DeliveryDetail>;
  sendAgain(id: string): Promise<DeliveryRow>;
  getReminderRules(): Promise<ReminderRules>;
  saveReminderRule<K extends EditableRuleKey>(
    key: K,
    settings: RuleSettings[K],
    reason: string | undefined,
  ): Promise<ReminderRules>;
  listAnnouncements(page: number): Promise<AnnouncementPage>;
  /** Checks the words and emails the administrator a code; nothing is sent yet. */
  startAnnouncement(input: AnnouncementInput): Promise<AnnouncementChallenge>;
  resendAnnouncementCode(challengeId: string): Promise<AnnouncementChallenge>;
  /** Queues the announcement, or schedules it when it has a time. */
  confirmAnnouncement(challengeId: string, code: string): Promise<Announcement>;
  /** Countries and exams an audience can use (the live catalogue). */
  getAudienceOptions(): Promise<AudienceOptions>;
  /** Active candidates an audience reaches now. */
  countAudience(filter: AudienceFilter): Promise<number>;
  /** Cancels a scheduled announcement before it starts. */
  cancelAnnouncement(id: string): Promise<Announcement>;
}
