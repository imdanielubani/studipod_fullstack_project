import type {
  BillingInvoice,
  BillingOverride,
  BillingPayment,
  BillingRefund,
  BillingSubscription,
} from '../../database/prisma/generated/client';
import { BILLING_CURRENCY, type BillingIntervalValue } from './billing.constants';
import { INTERVAL_FROM_DB } from './plan-views';

// Billing records as the webapp and the console see them. Amounts are US cents.

const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (date: Date | null | undefined): string | null => date?.toISOString() ?? null;
const lower = <T extends string>(value: T): Lowercase<T> => value.toLowerCase() as Lowercase<T>;

export interface PublicBillingSettings {
  readonly currency: typeof BILLING_CURRENCY;
  readonly showYearly: boolean;
  readonly trialDays: number;
  readonly paymentsEnabled: boolean;
  readonly supportEmail: string;
}

export interface CandidateSubscriptionView {
  readonly id: string;
  readonly status: Lowercase<BillingSubscription['status']>;
  readonly interval: BillingIntervalValue;
  readonly amountCents: number;
  readonly currency: typeof BILLING_CURRENCY;
  readonly currentPeriodEnd: string | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly trialEnd: string | null;
  readonly pastDueSince: string | null;
  /** The plan stops then if the payment still hasn't gone through. */
  readonly graceEndsAt: string | null;
  readonly startedAt: string;
}

export function graceEndsAt(
  subscription: Pick<BillingSubscription, 'pastDueSince' | 'status'>,
  graceDays: number,
): Date | null {
  if (subscription.status !== 'PAST_DUE' || !subscription.pastDueSince) return null;
  return new Date(subscription.pastDueSince.getTime() + graceDays * DAY_MS);
}

export function candidateSubscriptionView(
  subscription: BillingSubscription,
  graceDays: number,
): CandidateSubscriptionView {
  return {
    id: subscription.id,
    status: lower(subscription.status),
    interval: INTERVAL_FROM_DB[subscription.interval],
    amountCents: subscription.amountCents,
    currency: BILLING_CURRENCY,
    currentPeriodEnd: iso(subscription.currentPeriodEnd),
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    trialEnd: iso(subscription.trialEnd),
    pastDueSince: iso(subscription.pastDueSince),
    graceEndsAt: iso(graceEndsAt(subscription, graceDays)),
    startedAt: subscription.startedAt.toISOString(),
  };
}

export interface InvoiceRowView {
  readonly id: string;
  readonly number: string | null;
  readonly status: Lowercase<BillingInvoice['status']>;
  readonly amountDueCents: number;
  readonly amountPaidCents: number;
  readonly currency: typeof BILLING_CURRENCY;
  readonly issuedAt: string;
  readonly paidAt: string | null;
  readonly hostedInvoiceUrl: string | null;
  readonly invoicePdfUrl: string | null;
}

export function invoiceRowView(invoice: BillingInvoice): InvoiceRowView {
  return {
    id: invoice.id,
    number: invoice.number,
    status: lower(invoice.status),
    amountDueCents: invoice.amountDueCents,
    amountPaidCents: invoice.amountPaidCents,
    currency: BILLING_CURRENCY,
    issuedAt: invoice.issuedAt.toISOString(),
    paidAt: iso(invoice.paidAt),
    hostedInvoiceUrl: invoice.hostedInvoiceUrl,
    invoicePdfUrl: invoice.invoicePdfUrl,
  };
}

export interface CandidateInvoiceView extends InvoiceRowView {
  readonly amountRefundedCents: number;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly planName: string | null;
}

export function candidateInvoiceView(
  invoice: BillingInvoice & {
    readonly payment: BillingPayment | null;
    readonly subscription: { readonly plan: { readonly name: string } } | null;
  },
): CandidateInvoiceView {
  return {
    ...invoiceRowView(invoice),
    amountRefundedCents: invoice.payment?.amountRefundedCents ?? 0,
    periodStart: iso(invoice.periodStart),
    periodEnd: iso(invoice.periodEnd),
    planName: invoice.subscription?.plan.name ?? null,
  };
}

export type OverrideStatus = 'active' | 'expired' | 'ended';

export function overrideStatus(
  override: Pick<BillingOverride, 'expiresAt' | 'endedAt'>,
  now: Date,
): OverrideStatus {
  if (override.endedAt) return 'ended';
  if (override.expiresAt && override.expiresAt <= now) return 'expired';
  return 'active';
}

/** "Plus, monthly"; "Refund for Plus, monthly". */
export function paymentDescription(
  planName: string | null,
  interval: BillingSubscription['interval'] | null,
): string {
  const plan = planName ?? 'StudiPod plan';
  if (!interval) return plan;
  return `${plan}, ${interval === 'YEAR' ? 'yearly' : 'monthly'}`;
}

export function refundableCents(
  payment: Pick<BillingPayment, 'amountCents'>,
  refunds: readonly Pick<BillingRefund, 'amountCents' | 'status'>[],
): number {
  const taken = refunds
    .filter((refund) => refund.status === 'PENDING' || refund.status === 'SUCCEEDED')
    .reduce((sum, refund) => sum + refund.amountCents, 0);
  return Math.max(0, payment.amountCents - taken);
}
