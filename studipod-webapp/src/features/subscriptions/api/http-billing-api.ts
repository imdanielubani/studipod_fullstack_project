import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  BILLING_INTERVALS,
  INVOICES_PAGE_SIZE,
  SUBSCRIPTION_STATUSES,
  type BillingApi,
  type BillingInvoice,
  type BillingMe,
  type BillingPage,
  type BillingPlans,
  type BillingSync,
  type PlanView,
  type RedirectUrl,
  type WaitlistResult,
} from './contract';

/** Billing routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const BILLING_ENDPOINTS = {
  /** Public: no sign-in needed. */
  plans: '/billing/plans',
  me: '/billing/me',
  checkout: '/billing/checkout',
  syncCheckout: (sessionId: string) =>
    `/billing/checkout/sessions/${encodeURIComponent(sessionId)}/sync`,
  portal: '/billing/portal',
  invoices: (page: number) =>
    `/billing/invoices?${new URLSearchParams({ page: String(page), pageSize: String(INVOICES_PAGE_SIZE) }).toString()}`,
  invoice: (id: string) => `/billing/invoices/${encodeURIComponent(id)}`,
  waitlist: (planKey: string) => `/billing/plans/${encodeURIComponent(planKey)}/waitlist`,
} as const;

const isoDate = z.iso.datetime({ offset: true });
const cents = z.number().int().nonnegative();
const count = z.number().int().nonnegative();
const usd = z.literal('usd');

const priceSchema = z.object({ amountCents: cents, currency: usd });

export const planSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  badge: z.string().nullable(),
  comingSoonLabel: z.string().nullable(),
  position: z.number().int(),
  isVisible: z.boolean(),
  isDefault: z.boolean(),
  forSale: z.boolean(),
  prices: z.object({ month: priceSchema.nullable(), year: priceSchema.nullable() }),
  yearlySavingCents: cents.nullable(),
  yearlySavingPercent: z.number().nonnegative().nullable(),
  limits: z.object({
    partnerRequestsPerWeek: count.nullable(),
    studyGroupsMax: count,
    videoMinutesPerMonth: count.nullable(),
    videoFairUseHours: count.nullable(),
    prioritySupport: z.boolean(),
    groupMockSize: count.nullable(),
    examinerPractice: z.boolean(),
  }),
  features: z.array(z.string()),
}) satisfies z.ZodType<PlanView, unknown>;

const settingsSchema = z.object({
  currency: usd,
  showYearly: z.boolean(),
  trialDays: count,
  paymentsEnabled: z.boolean(),
  supportEmail: z.string(),
});

export const plansSchema = z.object({
  plans: z.array(planSchema),
  settings: settingsSchema,
}) satisfies z.ZodType<BillingPlans, unknown>;

const meShape = {
  plan: planSchema,
  source: z.enum(['default', 'subscription', 'complimentary']),
  subscription: z
    .object({
      id: z.string().min(1),
      status: z.enum(SUBSCRIPTION_STATUSES),
      interval: z.enum(BILLING_INTERVALS),
      amountCents: cents,
      currency: usd,
      currentPeriodEnd: isoDate.nullable(),
      cancelAtPeriodEnd: z.boolean(),
      trialEnd: isoDate.nullable(),
      pastDueSince: isoDate.nullable(),
      graceEndsAt: isoDate.nullable(),
      startedAt: isoDate,
    })
    .nullable(),
  complimentary: z.object({ expiresAt: isoDate.nullable(), reason: z.string() }).nullable(),
  usage: z.object({
    partnerRequests: z.object({ used: count, limit: count.nullable(), resetsAt: isoDate }),
    studyGroups: z.object({ used: count, limit: count }),
    videoMinutes: z.object({
      used: count,
      limit: count.nullable(),
      fairUseHours: count.nullable(),
      resetsAt: isoDate,
      tracked: z.boolean(),
    }),
  }),
  hasCustomer: z.boolean(),
  waitlistPlanKeys: z.array(z.string()),
  settings: settingsSchema,
};

export const meSchema = z.object(meShape) satisfies z.ZodType<BillingMe, unknown>;

export const syncSchema = z.object({
  ...meShape,
  checkoutStatus: z.enum(['open', 'complete', 'expired']).nullable(),
}) satisfies z.ZodType<BillingSync, unknown>;

export const invoiceSchema = z.object({
  id: z.string().min(1),
  number: z.string().nullable(),
  status: z.enum(['draft', 'open', 'paid', 'void', 'uncollectible']),
  amountDueCents: cents,
  amountPaidCents: cents,
  amountRefundedCents: cents,
  currency: usd,
  issuedAt: isoDate,
  paidAt: isoDate.nullable(),
  periodStart: isoDate.nullable(),
  periodEnd: isoDate.nullable(),
  planName: z.string().nullable(),
  hostedInvoiceUrl: z.string().nullable(),
  invoicePdfUrl: z.string().nullable(),
}) satisfies z.ZodType<BillingInvoice, unknown>;

export const invoicesSchema = z.object({
  items: z.array(invoiceSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: count,
  totalPages: count,
}) satisfies z.ZodType<BillingPage<BillingInvoice>, unknown>;

const redirectSchema = z.object({ url: z.string().min(1) }) satisfies z.ZodType<RedirectUrl>;

const waitlistSchema = z.object({
  planKey: z.string().min(1),
  joined: z.literal(true),
}) satisfies z.ZodType<WaitlistResult>;

export function createHttpBillingApi(baseUrl: string): BillingApi {
  const signedIn = <T>(
    path: string,
    schema: z.ZodType<T>,
    method: 'GET' | 'POST' = 'GET',
    body?: unknown,
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { method, schema, body, accessToken }),
    );

  return {
    plans: () => apiRequest(baseUrl, BILLING_ENDPOINTS.plans, { schema: plansSchema }),
    me: () => signedIn(BILLING_ENDPOINTS.me, meSchema),
    startCheckout: (input) => signedIn(BILLING_ENDPOINTS.checkout, redirectSchema, 'POST', input),
    syncCheckout: (sessionId) =>
      signedIn(BILLING_ENDPOINTS.syncCheckout(sessionId), syncSchema, 'POST'),
    openPortal: () => signedIn(BILLING_ENDPOINTS.portal, redirectSchema, 'POST'),
    invoices: (page) => signedIn(BILLING_ENDPOINTS.invoices(page), invoicesSchema),
    invoice: (id) => signedIn(BILLING_ENDPOINTS.invoice(id), invoiceSchema),
    joinWaitlist: (planKey) =>
      signedIn(BILLING_ENDPOINTS.waitlist(planKey), waitlistSchema, 'POST'),
  };
}
