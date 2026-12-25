import type {
  BillingInvoiceStatus,
  BillingRefundStatus,
  BillingSubscriptionStatus,
} from '../../database/prisma/generated/client';
import type { StripeObject } from '../../integrations/stripe/stripe-gateway';

// Reads the parts of Stripe objects billing keeps, from webhook JSON. Written against both
// the newer API layout (periods on subscription items, the invoice's subscription under
// parent.subscription_details, payments listed on the invoice) and the older one, so an
// account on either API version works.

type Json = Readonly<Record<string, unknown>>;

const obj = (value: unknown): Json | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;
const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
/** An id, whether the field holds the id or the expanded object. */
export const idOf = (value: unknown): string | null => str(value) ?? str(obj(value)?.id);
const listData = (value: unknown): Json[] => {
  const data = obj(value)?.data;
  return Array.isArray(data) ? data.map(obj).filter((item): item is Json => item !== null) : [];
};

/** A Unix time in seconds as a Date, or null. */
export function fromUnix(value: unknown): Date | null {
  const seconds = num(value);
  return seconds === null ? null : new Date(seconds * 1000);
}

export interface StripeEventFacts {
  readonly id: string;
  readonly type: string;
  readonly createdAt: Date;
  readonly object: Json;
}

export function eventFacts(event: StripeObject): StripeEventFacts | null {
  const id = str(event.id);
  const type = str(event.type);
  const object = obj(obj(event.data)?.object);
  const createdAt = fromUnix(event.created);
  if (!id || !type || !object || !createdAt) return null;
  return { id, type, createdAt, object };
}

const SUBSCRIPTION_STATUS: Record<string, BillingSubscriptionStatus> = {
  incomplete: 'INCOMPLETE',
  incomplete_expired: 'INCOMPLETE_EXPIRED',
  trialing: 'TRIALING',
  active: 'ACTIVE',
  past_due: 'PAST_DUE',
  unpaid: 'UNPAID',
  canceled: 'CANCELED',
  paused: 'PAUSED',
};

export interface SubscriptionFacts {
  readonly stripeSubscriptionId: string;
  readonly customerId: string | null;
  readonly status: BillingSubscriptionStatus;
  readonly stripePriceId: string | null;
  readonly amountCents: number;
  readonly currency: string;
  readonly interval: 'MONTH' | 'YEAR';
  readonly currentPeriodStart: Date | null;
  readonly currentPeriodEnd: Date | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly canceledAt: Date | null;
  readonly endedAt: Date | null;
  readonly trialEnd: Date | null;
  readonly startedAt: Date | null;
  readonly userId: string | null;
  readonly planId: string | null;
}

export function subscriptionFacts(subscription: Json): SubscriptionFacts | null {
  const id = str(subscription.id);
  const status = SUBSCRIPTION_STATUS[str(subscription.status) ?? ''];
  if (!id || !status) return null;
  const item = listData(subscription.items)[0] ?? null;
  const price = obj(item?.price) ?? obj(subscription.plan);
  const recurring = obj(price?.recurring);
  const interval = (str(recurring?.interval) ?? str(price?.interval)) === 'year' ? 'YEAR' : 'MONTH';
  const quantity = num(item?.quantity) ?? 1;
  const unit = num(price?.unit_amount) ?? num(price?.amount) ?? 0;
  const metadata = obj(subscription.metadata);
  const cancelAt = fromUnix(subscription.cancel_at);
  return {
    stripeSubscriptionId: id,
    customerId: idOf(subscription.customer),
    status,
    stripePriceId: str(price?.id),
    amountCents: Math.round(unit * quantity),
    currency: str(subscription.currency) ?? str(price?.currency) ?? 'usd',
    interval,
    currentPeriodStart:
      fromUnix(subscription.current_period_start) ?? fromUnix(item?.current_period_start),
    currentPeriodEnd:
      fromUnix(subscription.current_period_end) ?? fromUnix(item?.current_period_end),
    // Stripe's portal may cancel with a date (cancel_at) instead of the flag.
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true || cancelAt !== null,
    canceledAt: fromUnix(subscription.canceled_at),
    endedAt: fromUnix(subscription.ended_at),
    trialEnd: fromUnix(subscription.trial_end),
    startedAt: fromUnix(subscription.start_date) ?? fromUnix(subscription.created),
    userId: str(metadata?.userId),
    planId: str(metadata?.planId),
  };
}

const INVOICE_STATUS: Record<string, BillingInvoiceStatus> = {
  draft: 'DRAFT',
  open: 'OPEN',
  paid: 'PAID',
  void: 'VOID',
  uncollectible: 'UNCOLLECTIBLE',
};

export interface InvoiceFacts {
  readonly stripeInvoiceId: string;
  readonly customerId: string | null;
  readonly stripeSubscriptionId: string | null;
  readonly number: string | null;
  readonly status: BillingInvoiceStatus;
  readonly amountDueCents: number;
  readonly amountPaidCents: number;
  readonly currency: string;
  readonly hostedInvoiceUrl: string | null;
  readonly invoicePdfUrl: string | null;
  readonly periodStart: Date | null;
  readonly periodEnd: Date | null;
  readonly issuedAt: Date;
  readonly paidAt: Date | null;
  readonly paymentIntentId: string | null;
  readonly billingReason: string | null;
  readonly failureMessage: string | null;
}

export function invoiceFacts(invoice: Json): InvoiceFacts | null {
  const id = str(invoice.id);
  const status = INVOICE_STATUS[str(invoice.status) ?? ''];
  if (!id || !status) return null;
  const parent = obj(invoice.parent);
  const line = listData(invoice.lines)[0] ?? null;
  const linePeriod = obj(line?.period);
  const transitions = obj(invoice.status_transitions);
  const payment = obj(listData(invoice.payments)[0]?.payment);
  const lastError = obj(obj(invoice.last_finalization_error) ?? null);
  return {
    stripeInvoiceId: id,
    customerId: idOf(invoice.customer),
    stripeSubscriptionId:
      idOf(invoice.subscription) ?? idOf(obj(parent?.subscription_details)?.subscription),
    number: str(invoice.number),
    status,
    amountDueCents: num(invoice.amount_due) ?? 0,
    amountPaidCents: num(invoice.amount_paid) ?? 0,
    currency: str(invoice.currency) ?? 'usd',
    hostedInvoiceUrl: str(invoice.hosted_invoice_url),
    invoicePdfUrl: str(invoice.invoice_pdf),
    periodStart: fromUnix(linePeriod?.start) ?? fromUnix(invoice.period_start),
    periodEnd: fromUnix(linePeriod?.end) ?? fromUnix(invoice.period_end),
    issuedAt: fromUnix(invoice.created) ?? new Date(),
    paidAt: fromUnix(transitions?.paid_at),
    paymentIntentId: idOf(invoice.payment_intent) ?? idOf(payment?.payment_intent),
    billingReason: str(invoice.billing_reason),
    failureMessage: str(lastError?.message),
  };
}

/** invoice_payment.paid: which payment paid which invoice. */
export function invoicePaymentFacts(
  row: Json,
): { invoiceId: string; paymentIntentId: string } | null {
  const invoiceId = idOf(row.invoice);
  const paymentIntentId = idOf(obj(row.payment)?.payment_intent);
  return invoiceId && paymentIntentId ? { invoiceId, paymentIntentId } : null;
}

export interface ChargeFacts {
  readonly paymentIntentId: string | null;
  readonly invoiceId: string | null;
  readonly amountRefundedCents: number;
  readonly cardBrand: string | null;
  readonly cardLast4: string | null;
  readonly failureMessage: string | null;
  readonly refunds: readonly RefundFacts[];
}

export function chargeFacts(charge: Json): ChargeFacts {
  const card = obj(obj(charge.payment_method_details)?.card);
  return {
    paymentIntentId: idOf(charge.payment_intent),
    invoiceId: idOf(charge.invoice),
    amountRefundedCents: num(charge.amount_refunded) ?? 0,
    cardBrand: str(card?.brand),
    cardLast4: str(card?.last4),
    failureMessage: str(charge.failure_message),
    refunds: listData(charge.refunds)
      .map((refund) => refundFacts(refund))
      .filter((refund): refund is RefundFacts => refund !== null),
  };
}

const REFUND_STATUS: Record<string, BillingRefundStatus> = {
  pending: 'PENDING',
  requires_action: 'PENDING',
  succeeded: 'SUCCEEDED',
  failed: 'FAILED',
  canceled: 'CANCELED',
};

export interface RefundFacts {
  readonly stripeRefundId: string;
  readonly paymentIntentId: string | null;
  readonly amountCents: number;
  readonly status: BillingRefundStatus;
}

export function refundFacts(refund: Json): RefundFacts | null {
  const id = str(refund.id);
  const status = REFUND_STATUS[str(refund.status) ?? ''];
  const amount = num(refund.amount);
  if (!id || !status || amount === null) return null;
  return {
    stripeRefundId: id,
    paymentIntentId: idOf(refund.payment_intent),
    amountCents: amount,
    status,
  };
}

/** checkout.session.completed for a subscription. */
export function checkoutFacts(
  session: Json,
): { userId: string | null; customerId: string | null; subscriptionId: string | null } | null {
  if (str(session.mode) !== 'subscription') return null;
  return {
    userId: str(session.client_reference_id) ?? str(obj(session.metadata)?.userId),
    customerId: idOf(session.customer),
    subscriptionId: idOf(session.subscription),
  };
}
