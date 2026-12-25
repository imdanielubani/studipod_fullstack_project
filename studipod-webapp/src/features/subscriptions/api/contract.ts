/**
 * Plan & billing (studipod-backend `/billing`). Payments run on Stripe: checkout and the
 * payment method, cancelling, resuming and switching to yearly all happen on Stripe's own
 * pages, so card details never reach StudiPod. Money is whole US cents, always in dollars.
 */

export type BillingInterval = 'month' | 'year';
export const BILLING_INTERVALS = ['month', 'year'] as const satisfies readonly BillingInterval[];

export type PriceView = { amountCents: number; currency: 'usd' };

export type PlanLimits = {
  /** null: unlimited. */
  partnerRequestsPerWeek: number | null;
  /** 0: this plan can't create a study group. */
  studyGroupsMax: number;
  /** null: unlimited (fair use). */
  videoMinutesPerMonth: number | null;
  videoFairUseHours: number | null;
  prioritySupport: boolean;
  /** null: not included. */
  groupMockSize: number | null;
  examinerPractice: boolean;
};

export type PlanView = {
  id: string;
  key: string;
  name: string;
  description: string;
  /** "Most popular". */
  badge: string | null;
  /** "Coming in 2027": shown instead of a price; can't be bought, only waitlisted. */
  comingSoonLabel: string | null;
  position: number;
  isVisible: boolean;
  /** The Free plan. */
  isDefault: boolean;
  forSale: boolean;
  prices: { month: PriceView | null; year: PriceView | null };
  yearlySavingCents: number | null;
  yearlySavingPercent: number | null;
  limits: PlanLimits;
  /** Marketing bullets, in order. */
  features: string[];
};

export type BillingPublicSettings = {
  currency: 'usd';
  showYearly: boolean;
  trialDays: number;
  paymentsEnabled: boolean;
  supportEmail: string;
};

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

export type BillingSubscription = {
  id: string;
  status: SubscriptionStatus;
  interval: BillingInterval;
  amountCents: number;
  currency: 'usd';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  trialEnd: string | null;
  pastDueSince: string | null;
  /** The plan stops then if the payment is still missing. */
  graceEndsAt: string | null;
  startedAt: string;
};

export type BillingComplimentary = { expiresAt: string | null; reason: string };

export type BillingUsage = {
  partnerRequests: { used: number; limit: number | null; resetsAt: string };
  studyGroups: { used: number; limit: number };
  /** Video calls aren't counted yet: `used` is 0 and `tracked` false until they are. */
  videoMinutes: {
    used: number;
    limit: number | null;
    fairUseHours: number | null;
    resetsAt: string;
    tracked: boolean;
  };
};

export type BillingSource = 'default' | 'subscription' | 'complimentary';

/** `GET /billing/me`: the plan in force for the signed-in candidate. */
export type BillingMe = {
  plan: PlanView;
  source: BillingSource;
  subscription: BillingSubscription | null;
  complimentary: BillingComplimentary | null;
  usage: BillingUsage;
  /** A Stripe customer exists, so the Customer Portal can open. */
  hasCustomer: boolean;
  waitlistPlanKeys: string[];
  settings: BillingPublicSettings;
};

export type CheckoutStatus = 'open' | 'complete' | 'expired';

/** `POST /billing/checkout/sessions/:id/sync`. */
export type BillingSync = BillingMe & { checkoutStatus: CheckoutStatus | null };

/** `GET /billing/plans` (public). */
export type BillingPlans = { plans: PlanView[]; settings: BillingPublicSettings };

export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';

export type BillingInvoice = {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  amountDueCents: number;
  amountPaidCents: number;
  amountRefundedCents: number;
  currency: 'usd';
  issuedAt: string;
  paidAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  planName: string | null;
  /** Stripe's page for the invoice. */
  hostedInvoiceUrl: string | null;
  invoicePdfUrl: string | null;
};

export type BillingPage<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type CheckoutInput = { planKey: string; interval: BillingInterval };
export type RedirectUrl = { url: string };
export type WaitlistResult = { planKey: string; joined: true };

export const BILLING_ERROR_CODES = {
  /** Payments aren't set up on the server (or this build has no API). */
  notConfigured: 'billing.not_configured',
  planNotForSale: 'billing.plan_not_for_sale',
  /** Already paying: changes happen in the Customer Portal instead. */
  alreadySubscribed: 'billing.already_subscribed',
  planNotFound: 'billing.plan_not_found',
  stripeFailed: 'billing.stripe_failed',
  /** The checkout session isn't this candidate's. */
  subscriptionNotFound: 'billing.subscription_not_found',
  /** Nothing to manage yet: no Stripe customer. */
  noCustomer: 'billing.no_customer',
  /** An invoice that isn't this candidate's. */
  paymentNotFound: 'billing.payment_not_found',
} as const;

export const INVOICES_PAGE_SIZE = 20;

export type BillingApi = {
  plans: () => Promise<BillingPlans>;
  me: () => Promise<BillingMe>;
  startCheckout: (input: CheckoutInput) => Promise<RedirectUrl>;
  syncCheckout: (sessionId: string) => Promise<BillingSync>;
  openPortal: () => Promise<RedirectUrl>;
  invoices: (page: number) => Promise<BillingPage<BillingInvoice>>;
  invoice: (id: string) => Promise<BillingInvoice>;
  joinWaitlist: (planKey: string) => Promise<WaitlistResult>;
};
