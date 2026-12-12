import { z } from 'zod';

/**
 * Notifications › Templates (email, push and in-app messages), Delivery log and
 * Reminder rules. Implemented in studipod-backend under /api/v1/admin/notifications.
 * Reading needs notifications.view; publishing, turning messages off or on, sending a
 * test, sending again and changing rules need notifications.manage. Email wording keeps
 * using the email template editor (/admin/email-templates). The delivery log keeps that
 * a message was sent for 30 days, never what it said.
 */
const enc = encodeURIComponent;

export const CHANNELS = ['email', 'push', 'inApp'] as const;
export type Channel = (typeof CHANNELS)[number];

/** Push and in-app messages are written here; email has its own editor. */
export const EDITABLE_CHANNELS = ['push', 'inApp'] as const;
export type EditableChannel = (typeof EDITABLE_CHANNELS)[number];

export const GROUPS = ['messages', 'sessions', 'reminders', 'account'] as const;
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
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const FIRST_BEFORE = ['48h', '24h', '12h', '6h'] as const;
export type FirstBefore = (typeof FIRST_BEFORE)[number];
export const SECOND_BEFORE = ['2h', '1h', '30m'] as const;
export type SecondBefore = (typeof SECOND_BEFORE)[number];

export const REMINDER_RULE_KEYS = ['session', 'billing', 'inactivity'] as const;
export type ReminderRuleKey = (typeof REMINDER_RULE_KEYS)[number];

export const TEMPLATES_PAGE_SIZE = 8;
export const DELIVERIES_PAGE_SIZE = 8;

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

const personRefSchema = z.object({ id: z.string(), shortId: z.string(), name: z.string() });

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

export const reminderRulesSchema = z.object({
  session: sessionRuleSchema.extend(changedSchema.shape),
  inactivity: inactivityRuleSchema.extend(changedSchema.shape),
  billing: billingRuleSchema,
});
export type ReminderRules = z.infer<typeof reminderRulesSchema>;

export type RuleSettings = { session: SessionRule; inactivity: InactivityRule };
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
}
