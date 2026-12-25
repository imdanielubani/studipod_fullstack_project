import type {
  BillingApi,
  BillingInvoice,
  BillingMe,
  PlanView,
} from '@/features/subscriptions/api/contract';

/** Test fixtures only: the app itself never shows made-up plans or invoices. */
export const SETTINGS = {
  currency: 'usd',
  showYearly: true,
  trialDays: 0,
  paymentsEnabled: true,
  supportEmail: 'support@example.com',
} as const satisfies BillingMe['settings'];

export const FREE: PlanView = {
  id: 'p-free',
  key: 'free',
  name: 'Free',
  description: 'For trying StudiPod',
  badge: null,
  comingSoonLabel: null,
  position: 0,
  isVisible: true,
  isDefault: true,
  forSale: false,
  prices: { month: null, year: null },
  yearlySavingCents: null,
  yearlySavingPercent: null,
  limits: {
    partnerRequestsPerWeek: 5,
    studyGroupsMax: 0,
    videoMinutesPerMonth: 60,
    videoFairUseHours: null,
    prioritySupport: false,
    groupMockSize: null,
    examinerPractice: false,
  },
  features: ['5 partner requests a week'],
};

export const PLUS: PlanView = {
  ...FREE,
  id: 'p-plus',
  key: 'plus',
  name: 'Plus',
  description: 'For serious study',
  badge: 'Most popular',
  position: 1,
  isDefault: false,
  forSale: true,
  prices: {
    month: { amountCents: 999, currency: 'usd' },
    year: { amountCents: 9588, currency: 'usd' },
  },
  yearlySavingCents: 2400,
  yearlySavingPercent: 20,
  limits: {
    partnerRequestsPerWeek: null,
    studyGroupsMax: 10,
    videoMinutesPerMonth: null,
    videoFairUseHours: 50,
    prioritySupport: true,
    groupMockSize: null,
    examinerPractice: false,
  },
  features: ['Unlimited partner requests'],
};

export const PREMIUM: PlanView = {
  ...PLUS,
  id: 'p-premium',
  key: 'premium',
  name: 'Premium',
  badge: null,
  comingSoonLabel: 'Coming in 2027',
  position: 2,
  forSale: false,
  prices: { month: null, year: null },
  yearlySavingCents: null,
  yearlySavingPercent: null,
  limits: { ...PLUS.limits, groupMockSize: 6, examinerPractice: true },
  features: ['Group video mocks for up to 6 people'],
};

const RESETS = '2026-12-28T00:00:00.000Z';

export const FREE_ME: BillingMe = {
  plan: FREE,
  source: 'default',
  subscription: null,
  complimentary: null,
  usage: {
    partnerRequests: { used: 1, limit: 5, resetsAt: RESETS },
    studyGroups: { used: 0, limit: 0 },
    videoMinutes: { used: 0, limit: 60, fairUseHours: null, resetsAt: RESETS, tracked: false },
  },
  hasCustomer: false,
  waitlistPlanKeys: [],
  settings: SETTINGS,
};

export const PLUS_ME: BillingMe = {
  ...FREE_ME,
  plan: PLUS,
  source: 'subscription',
  subscription: {
    id: 'sub-1',
    status: 'active',
    interval: 'month',
    amountCents: 999,
    currency: 'usd',
    currentPeriodEnd: '2027-01-26T12:00:00.000Z',
    cancelAtPeriodEnd: false,
    trialEnd: null,
    pastDueSince: null,
    graceEndsAt: null,
    startedAt: '2026-12-26T12:00:00.000Z',
  },
  usage: {
    partnerRequests: { used: 3, limit: null, resetsAt: RESETS },
    studyGroups: { used: 1, limit: 10 },
    videoMinutes: { used: 0, limit: null, fairUseHours: 50, resetsAt: RESETS, tracked: false },
  },
  hasCustomer: true,
};

export const INVOICE: BillingInvoice = {
  id: 'in_1',
  number: 'SP-0001',
  status: 'paid',
  amountDueCents: 999,
  amountPaidCents: 999,
  amountRefundedCents: 0,
  currency: 'usd',
  issuedAt: '2026-12-26T12:00:00.000Z',
  paidAt: '2026-12-26T12:00:00.000Z',
  periodStart: '2026-12-26T12:00:00.000Z',
  periodEnd: '2027-01-26T12:00:00.000Z',
  planName: 'Plus',
  hostedInvoiceUrl: 'https://invoice.stripe.com/i/acct_1/in_1',
  invoicePdfUrl: 'https://pay.stripe.com/invoice/acct_1/in_1/pdf',
};

const reject = () => Promise.reject(new Error('not used in this test'));

/** A billing API whose every call fails unless the test gives it an answer. */
export function fakeBillingApi(overrides: Partial<BillingApi> = {}): BillingApi {
  return {
    plans: () => Promise.resolve({ plans: [FREE, PLUS, PREMIUM], settings: SETTINGS }),
    me: () => Promise.resolve(FREE_ME),
    startCheckout: reject,
    syncCheckout: reject,
    openPortal: reject,
    invoices: () => Promise.resolve({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 0 }),
    invoice: reject,
    joinWaitlist: reject,
    ...overrides,
  };
}
