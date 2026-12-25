// Billing: limits, error codes, audit event names and the words shared by the candidate
// routes, the admin routes and the Stripe webhooks. Every amount is in US cents.

/** Everyone pays in US dollars, whatever their country. */
export const BILLING_CURRENCY = 'usd' as const;

export const BILLING_RULES = {
  pageSize: 20,
  maxPageSize: 100,
  nameMax: 60,
  descriptionMax: 200,
  badgeMax: 40,
  comingSoonMax: 60,
  featureMax: 120,
  maxFeatures: 12,
  maxPlans: 12,
  /** $0.50 is Stripe's smallest US dollar charge; $9,999.99 a ceiling against typos. */
  minPriceCents: 50,
  maxPriceCents: 999_999,
  limitMax: 10_000,
  reasonMin: 3,
  reasonMax: 500,
  trialDays: { min: 0, max: 90 },
  gracePeriodDays: { min: 0, max: 30 },
  statementDescriptor: { min: 5, max: 22 },
  /** Complimentary plans: 1 day to 3 years, or until ended. */
  overrideDays: { min: 1, max: 1095 },
  /** Months of revenue on the Overview chart. */
  chartMonths: 12,
  recentPayments: 5,
  codeLength: 6,
  codeTtlMs: 10 * 60 * 1000,
  resendCooldownMs: 60 * 1000,
  maxResends: 3,
  maxCodeAttempts: 5,
  challengeTtlMs: 30 * 60 * 1000,
} as const;

/** Stripe statement descriptors: letters, numbers, spaces and . , - only. */
export const STATEMENT_DESCRIPTOR_PATTERN = /^[A-Za-z0-9 .,-]*[A-Za-z][A-Za-z0-9 .,-]*$/;

export const BILLING_INTERVALS = ['month', 'year'] as const;
export type BillingIntervalValue = (typeof BILLING_INTERVALS)[number];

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
export type SubscriptionStatusValue = (typeof SUBSCRIPTION_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'succeeded',
  'failed',
  'refunded',
  'partially_refunded',
] as const;
export type PaymentStatusValue = (typeof PAYMENT_STATUSES)[number];

export const BILLING_ERROR_CODES = {
  notConfigured: 'billing.not_configured',
  planNotFound: 'billing.plan_not_found',
  planNotForSale: 'billing.plan_not_for_sale',
  alreadySubscribed: 'billing.already_subscribed',
  noCustomer: 'billing.no_customer',
  subscriptionNotFound: 'billing.subscription_not_found',
  paymentNotFound: 'billing.payment_not_found',
  overrideNotFound: 'billing.override_not_found',
  userNotFound: 'billing.user_not_found',
  invalidState: 'billing.invalid_state',
  refundTooLarge: 'billing.refund_too_large',
  keyTaken: 'billing.key_taken',
  defaultPlan: 'billing.default_plan',
  invalidOrder: 'billing.invalid_order',
  stripeFailed: 'billing.stripe_failed',
  webhookUnconfigured: 'billing.webhook_unconfigured',
  webhookSignature: 'billing.webhook_signature',
} as const;

export const BILLING_AUDIT = {
  planCreated: 'admin.billing.plan_created',
  planUpdated: 'admin.billing.plan_updated',
  priceChanged: 'admin.billing.price_changed',
  plansReordered: 'admin.billing.plans_reordered',
  subscriptionCancelled: 'admin.billing.subscription_cancelled',
  subscriptionResumed: 'admin.billing.subscription_resumed',
  refundCodeSent: 'admin.billing.refund_code_sent',
  refundCodeFailed: 'admin.billing.refund_code_failed',
  refunded: 'admin.billing.refunded',
  overrideGranted: 'admin.billing.override_granted',
  overrideEnded: 'admin.billing.override_ended',
  settingsUpdated: 'admin.billing.settings_updated',
} as const;

/** Admin bell notices. */
export const BILLING_NOTICES = {
  paymentFailed: 'billing.payment_failed',
  refunded: 'billing.refunded',
} as const;

/** Notification keys sent to candidates (catalogue: billing-notification-catalogue.ts). */
export const BILLING_NOTIFICATION_KEYS = {
  paymentFailed: 'billing.payment-failed',
  receipt: 'billing.receipt',
  ended: 'billing.subscription-ended',
} as const;

/** Where Stripe sends events, after the API prefix and version. */
export const STRIPE_WEBHOOK_PATH = 'payments/stripe/webhook';

/** The webapp pages Stripe returns to. */
export const BILLING_RETURN_PATHS = {
  success: '/settings/plan-and-billing/checkout/success',
  cancelled: '/settings/plan-and-billing/checkout/cancelled',
  portal: '/settings/plan-and-billing',
} as const;
