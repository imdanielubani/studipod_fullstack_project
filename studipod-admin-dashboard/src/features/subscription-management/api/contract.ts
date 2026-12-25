import { z } from 'zod';

/**
 * Business › Billing. Implemented in studipod-backend under /api/v1/admin/billing.
 * Reading needs billing.view; plan changes need plans.manage too; every other change needs
 * billing.manage too. Money is always whole US cents (currency "usd"); dates are ISO strings.
 * Refunds are confirmed with a 6-digit code emailed to the administrator.
 */
const enc = encodeURIComponent;

export const INTERVALS = ['month', 'year'] as const;
export type Interval = (typeof INTERVALS)[number];

export const SUBSCRIPTION_STATUSES = [
  'incomplete',
  'incomplete_expired',
  'trialing',
  'active',
  'past_due',
  'unpaid',
  'canceled',
  'paused',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** The status tabs on Subscriptions (the page carries a count for each). */
export const SUBSCRIPTION_TABS = ['all', 'active', 'trialing', 'past_due', 'canceled'] as const;
export type SubscriptionTab = (typeof SUBSCRIPTION_TABS)[number];

export const TRANSACTION_TYPES = ['all', 'payment', 'refund'] as const;
export type TransactionTypeFilter = (typeof TRANSACTION_TYPES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'succeeded',
  'failed',
  'refunded',
  'partially_refunded',
] as const;
export const REFUND_STATUSES = ['pending', 'succeeded', 'failed', 'canceled'] as const;

export const OVERRIDE_FILTERS = ['active', 'ended', 'all'] as const;
export type OverrideFilter = (typeof OVERRIDE_FILTERS)[number];

export const TIMELINE_KINDS = [
  'started',
  'renewed',
  'payment_failed',
  'recovered',
  'cancel_scheduled',
  'resumed',
  'ended',
  'plan_changed',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/** The event types to tick when adding the webhook endpoint in Stripe. */
export const STRIPE_WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.finalized',
  'invoice.voided',
  'invoice_payment.paid',
  'charge.succeeded',
  'charge.refunded',
  'refund.created',
  'refund.updated',
] as const;

/** The server settings that connect Stripe (never shown or stored in the console). */
export const STRIPE_ENV_NAMES = {
  secretKey: 'STRIPE_SECRET_KEY',
  webhookSecret: 'STRIPE_WEBHOOK_SECRET',
} as const;

/** Limits the backend applies. */
export const BILLING_LIMITS = {
  pageSize: 20,
  search: 100,
  nameMax: 60,
  descriptionMax: 200,
  badgeMax: 40,
  comingSoonMax: 60,
  featuresMax: 12,
  featureMax: 120,
  /** Prices in cents. */
  priceMinCents: 50,
  priceMaxCents: 999_999,
  limitMax: 10_000,
  keyPattern: /^[a-z][a-z0-9-]{1,39}$/,
  reasonMin: 3,
  reasonMax: 500,
  overrideDaysMin: 1,
  overrideDaysMax: 1095,
  trialDaysMax: 90,
  graceDaysMax: 30,
  descriptorMin: 5,
  descriptorMax: 22,
  descriptorPattern: /^[A-Za-z0-9 .,-]+$/,
  codeLength: 6,
} as const;

/** Error codes the billing screens branch on. */
export const BILLING_ERROR_CODES = {
  notConfigured: 'billing.not_configured',
  keyTaken: 'billing.key_taken',
  defaultPlan: 'billing.default_plan',
  invalidOrder: 'billing.invalid_order',
  planNotFound: 'billing.plan_not_found',
  subscriptionNotFound: 'billing.subscription_not_found',
  paymentNotFound: 'billing.payment_not_found',
  invalidState: 'billing.invalid_state',
  stripeFailed: 'billing.stripe_failed',
  refundTooLarge: 'billing.refund_too_large',
  validation: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  accountLocked: 'ACCOUNT_LOCKED',
} as const;

// ---------------------------------------------------------------------------
// Queries and endpoints
// ---------------------------------------------------------------------------

export type SubscriptionListQuery = {
  status: SubscriptionTab;
  planId: string | null;
  search: string;
  page: number;
};

export type TransactionListQuery = {
  type: TransactionTypeFilter;
  /** One of PAYMENT_STATUSES or REFUND_STATUSES; null for any. */
  status: string | null;
  search: string;
  page: number;
};

export type OverrideListQuery = { status: OverrideFilter; search: string; page: number };

function queryString(entries: ReadonlyArray<[string, string | null | undefined]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of entries) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : '';
}

const pageParam = (page: number) => (page > 1 ? String(page) : null);

export const BILLING_ENDPOINTS = {
  overview: 'admin/billing/overview',
  plans: 'admin/billing/plans',
  plan: (id: string) => `admin/billing/plans/${enc(id)}`,
  planOrder: 'admin/billing/plans/order',
  subscriptions: (q: SubscriptionListQuery) =>
    `admin/billing/subscriptions${queryString([
      ['status', q.status === 'all' ? null : q.status],
      ['planId', q.planId],
      ['search', q.search.trim()],
      ['page', pageParam(q.page)],
    ])}`,
  subscription: (id: string) => `admin/billing/subscriptions/${enc(id)}`,
  cancelSubscription: (id: string) => `admin/billing/subscriptions/${enc(id)}/cancel`,
  resumeSubscription: (id: string) => `admin/billing/subscriptions/${enc(id)}/resume`,
  transactions: (q: TransactionListQuery) =>
    `admin/billing/transactions${queryString([
      ['type', q.type === 'all' ? null : q.type],
      ['status', q.status],
      ['search', q.search.trim()],
      ['page', pageParam(q.page)],
    ])}`,
  payment: (paymentId: string) => `admin/billing/transactions/${enc(paymentId)}`,
  refund: (paymentId: string) => `admin/billing/transactions/${enc(paymentId)}/refund`,
  confirmChallenge: (challengeId: string) => `admin/billing/challenges/${enc(challengeId)}/confirm`,
  resendChallenge: (challengeId: string) => `admin/billing/challenges/${enc(challengeId)}/resend`,
  entitlements: 'admin/billing/entitlements',
  overrides: (q: OverrideListQuery) =>
    `admin/billing/entitlements/overrides${queryString([
      ['status', q.status === 'all' ? 'all' : q.status],
      ['search', q.search.trim()],
      ['page', pageParam(q.page)],
    ])}`,
  grantOverride: 'admin/billing/entitlements/overrides',
  endOverride: (id: string) => `admin/billing/entitlements/overrides/${enc(id)}/end`,
  user: (userId: string) => `admin/billing/users/${enc(userId)}`,
  settings: 'admin/billing/settings',
} as const;

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

const iso = z.string();
const cents = z.number().int();
const count = z.number().int().min(0);
const usd = z.literal('usd');

const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: count,
    totalPages: count,
  });

export const priceViewSchema = z.object({ amountCents: cents, currency: usd });
export type PriceView = z.infer<typeof priceViewSchema>;

export const planLimitsSchema = z.object({
  /** null = unlimited. */
  partnerRequestsPerWeek: count.nullable(),
  /** 0 = they can't create a study group. */
  studyGroupsMax: count,
  /** null = unlimited (fair use). */
  videoMinutesPerMonth: count.nullable(),
  videoFairUseHours: count.nullable(),
  prioritySupport: z.boolean(),
  /** null = not included. */
  groupMockSize: count.nullable(),
  examinerPractice: z.boolean(),
});
export type PlanLimits = z.infer<typeof planLimitsSchema>;

export const planViewSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string(),
  badge: z.string().nullable(),
  comingSoonLabel: z.string().nullable(),
  position: z.number().int(),
  isVisible: z.boolean(),
  /** The Free plan everyone starts on. */
  isDefault: z.boolean(),
  forSale: z.boolean(),
  prices: z.object({ month: priceViewSchema.nullable(), year: priceViewSchema.nullable() }),
  yearlySavingCents: cents.nullable(),
  yearlySavingPercent: z.number().nullable(),
  limits: planLimitsSchema,
  features: z.array(z.string()),
});
export type PlanView = z.infer<typeof planViewSchema>;

export const priceHistorySchema = z.object({
  id: z.string(),
  interval: z.enum(INTERVALS),
  amountCents: cents,
  createdAt: iso,
  archivedAt: iso.nullable(),
  stripePriceId: z.string().nullable(),
});
export type PriceHistoryEntry = z.infer<typeof priceHistorySchema>;

export const adminPlanSchema = planViewSchema.extend({
  stripe: z.object({
    productId: z.string().nullable(),
    monthPriceId: z.string().nullable(),
    yearPriceId: z.string().nullable(),
    synced: z.boolean(),
  }),
  activeSubscribers: count,
  complimentaryUsers: count,
  waitlistCount: count,
  priceHistory: z.array(priceHistorySchema),
  updatedAt: iso,
});
export type AdminPlan = z.infer<typeof adminPlanSchema>;

export const planListSchema = z.object({ items: z.array(adminPlanSchema) });
export type PlanList = z.infer<typeof planListSchema>;

/** A candidate; null when their account was erased. */
export const userRefSchema = z
  .object({
    id: z.string(),
    fullName: z.string(),
    email: z.string(),
    photoUrl: z.string().nullable(),
  })
  .nullable();
export type UserRef = z.infer<typeof userRefSchema>;

export const stripeStatusSchema = z.object({
  connected: z.boolean(),
  mode: z.enum(['test', 'live']).nullable(),
  secretKeySet: z.boolean(),
  webhookSecretSet: z.boolean(),
  webhookUrl: z.string(),
  lastEventAt: iso.nullable(),
});
export type StripeStatus = z.infer<typeof stripeStatusSchema>;

export const transactionRowSchema = z.object({
  id: z.string(),
  type: z.enum(['payment', 'refund']),
  user: userRefSchema,
  amountCents: cents,
  currency: usd,
  /** Payments: pending, succeeded, failed, refunded, partially_refunded. Refunds: pending, succeeded, failed, canceled. */
  status: z.string(),
  /** "Plus, monthly" or "Refund for Plus, monthly". */
  description: z.string(),
  occurredAt: iso,
  paymentId: z.string(),
});
export type TransactionRow = z.infer<typeof transactionRowSchema>;

export const overviewSchema = z.object({
  generatedAt: iso,
  currency: usd,
  mrrCents: cents,
  activeSubscriptions: count,
  trialing: count,
  pastDue: count,
  newThisMonth: count,
  cancelledThisMonth: count,
  revenueThisMonthCents: cents,
  refundsThisMonthCents: cents,
  failedPaymentsThisMonth: count,
  /** The last 12 months, oldest first ("2026-12"). */
  revenueByMonth: z.array(
    z.object({ month: z.string(), revenueCents: cents, refundsCents: cents }),
  ),
  recentTransactions: z.array(transactionRowSchema),
  stripe: stripeStatusSchema,
});
export type BillingOverview = z.infer<typeof overviewSchema>;

export const invoiceRowSchema = z.object({
  id: z.string(),
  number: z.string().nullable(),
  status: z.string(),
  amountDueCents: cents,
  amountPaidCents: cents,
  currency: usd,
  issuedAt: iso,
  paidAt: iso.nullable(),
  hostedInvoiceUrl: z.string().nullable(),
  invoicePdfUrl: z.string().nullable(),
});
export type InvoiceRow = z.infer<typeof invoiceRowSchema>;

export const subscriptionRowSchema = z.object({
  id: z.string(),
  user: userRefSchema,
  plan: z.object({ id: z.string(), name: z.string() }),
  status: z.enum(SUBSCRIPTION_STATUSES),
  interval: z.enum(INTERVALS),
  amountCents: cents,
  currency: usd,
  currentPeriodEnd: iso.nullable(),
  cancelAtPeriodEnd: z.boolean(),
  startedAt: iso,
  endedAt: iso.nullable(),
  stripeSubscriptionId: z.string(),
});
export type SubscriptionRow = z.infer<typeof subscriptionRowSchema>;

export const subscriptionPageSchema = pageOf(subscriptionRowSchema).extend({
  counts: z.object({
    all: count,
    active: count,
    trialing: count,
    past_due: count,
    canceled: count,
  }),
});
export type SubscriptionPage = z.infer<typeof subscriptionPageSchema>;

export const timelineEntrySchema = z.object({
  id: z.string(),
  kind: z.enum(TIMELINE_KINDS),
  note: z.string().nullable(),
  administratorName: z.string().nullable(),
  createdAt: iso,
});
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

export const subscriptionDetailSchema = subscriptionRowSchema.extend({
  canceledAt: iso.nullable(),
  trialEnd: iso.nullable(),
  pastDueSince: iso.nullable(),
  graceEndsAt: iso.nullable(),
  timeline: z.array(timelineEntrySchema),
  invoices: z.array(invoiceRowSchema),
});
export type SubscriptionDetail = z.infer<typeof subscriptionDetailSchema>;

export const transactionPageSchema = pageOf(transactionRowSchema);
export type TransactionPage = z.infer<typeof transactionPageSchema>;

export const refundSchema = z.object({
  id: z.string(),
  amountCents: cents,
  status: z.string(),
  reason: z.string().nullable(),
  administratorName: z.string().nullable(),
  createdAt: iso,
});
export type Refund = z.infer<typeof refundSchema>;

export const paymentDetailSchema = z.object({
  id: z.string(),
  user: userRefSchema,
  amountCents: cents,
  amountRefundedCents: cents,
  refundableCents: cents,
  currency: usd,
  status: z.string(),
  failureMessage: z.string().nullable(),
  cardBrand: z.string().nullable(),
  cardLast4: z.string().nullable(),
  occurredAt: iso,
  stripePaymentIntentId: z.string().nullable(),
  invoice: invoiceRowSchema.nullable(),
  subscriptionId: z.string().nullable(),
  planName: z.string().nullable(),
  refunds: z.array(refundSchema),
});
export type PaymentDetail = z.infer<typeof paymentDetailSchema>;

export const billingChallengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type BillingChallenge = z.infer<typeof billingChallengeSchema>;

export const refundStartedSchema = z.object({ challenge: billingChallengeSchema });

export const entitlementsSchema = z.object({
  plans: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      name: z.string(),
      isDefault: z.boolean(),
      limits: planLimitsSchema,
    }),
  ),
});
export type Entitlements = z.infer<typeof entitlementsSchema>;

export const overrideRowSchema = z.object({
  id: z.string(),
  user: userRefSchema,
  plan: z.object({ id: z.string(), name: z.string() }),
  reason: z.string(),
  startsAt: iso,
  /** null = until someone ends it. */
  expiresAt: iso.nullable(),
  endedAt: iso.nullable(),
  grantedByName: z.string().nullable(),
  status: z.enum(['active', 'expired', 'ended']),
});
export type OverrideRow = z.infer<typeof overrideRowSchema>;

export const overridePageSchema = pageOf(overrideRowSchema);
export type OverridePage = z.infer<typeof overridePageSchema>;

export const userBillingSchema = z.object({
  plan: z.object({ id: z.string(), key: z.string(), name: z.string() }),
  source: z.enum(['default', 'subscription', 'complimentary']),
  subscription: subscriptionRowSchema.nullable(),
  complimentary: overrideRowSchema.nullable(),
  overrides: z.array(overrideRowSchema),
  recentPayments: z.array(transactionRowSchema),
});
export type UserBilling = z.infer<typeof userBillingSchema>;

export const billingSettingsSchema = z.object({
  settings: z.object({
    currency: usd,
    currencyFixed: z.literal(true),
    trialDays: count,
    gracePeriodDays: count,
    statementDescriptor: z.string(),
    showYearly: z.boolean(),
    supportEmail: z.string(),
    updatedAt: iso,
  }),
  stripe: stripeStatusSchema,
});
export type BillingSettingsView = z.infer<typeof billingSettingsSchema>;

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export type PlanInput = {
  name: string;
  description: string;
  badge: string | null;
  comingSoonLabel: string | null;
  isVisible: boolean;
  /** null = no monthly price. The default plan must have none. */
  monthlyPriceCents: number | null;
  yearlyPriceCents: number | null;
  features: string[];
  limits: PlanLimits;
  /** An optional note for the audit log. */
  reason?: string;
};

export type NewPlanInput = PlanInput & { key: string };

export type RefundInput = { amountCents: number; reason: string };

export type GrantOverrideInput = {
  userId: string;
  planId: string;
  /** null = until someone ends it. */
  days: number | null;
  reason: string;
};

export type BillingSettingsPatch = Partial<{
  trialDays: number;
  gracePeriodDays: number;
  statementDescriptor: string;
  showYearly: boolean;
  supportEmail: string;
}> & { reason?: string };

export interface BillingApi {
  getOverview(): Promise<BillingOverview>;
  listPlans(): Promise<PlanList>;
  getPlan(id: string): Promise<AdminPlan>;
  createPlan(input: NewPlanInput): Promise<AdminPlan>;
  updatePlan(id: string, input: Partial<PlanInput>): Promise<AdminPlan>;
  reorderPlans(planIds: string[]): Promise<PlanList>;
  listSubscriptions(query: SubscriptionListQuery): Promise<SubscriptionPage>;
  getSubscription(id: string): Promise<SubscriptionDetail>;
  cancelSubscription(id: string, reason: string): Promise<SubscriptionDetail>;
  resumeSubscription(id: string, reason: string): Promise<SubscriptionDetail>;
  listTransactions(query: TransactionListQuery): Promise<TransactionPage>;
  getPayment(paymentId: string): Promise<PaymentDetail>;
  /** Step 1 of a refund: emails the administrator a code. Nothing is refunded yet. */
  startRefund(paymentId: string, input: RefundInput): Promise<BillingChallenge>;
  /** Step 2: the code makes the refund in Stripe. */
  confirmChallenge(challengeId: string, code: string): Promise<PaymentDetail>;
  resendChallenge(challengeId: string): Promise<BillingChallenge>;
  getEntitlements(): Promise<Entitlements>;
  listOverrides(query: OverrideListQuery): Promise<OverridePage>;
  grantOverride(input: GrantOverrideInput): Promise<OverrideRow>;
  endOverride(id: string, reason: string): Promise<OverrideRow>;
  getUserBilling(userId: string): Promise<UserBilling>;
  getSettings(): Promise<BillingSettingsView>;
  updateSettings(patch: BillingSettingsPatch): Promise<BillingSettingsView>;
}
