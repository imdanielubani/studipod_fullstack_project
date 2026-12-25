import type {
  BillingInvoice,
  BillingOverride,
  BillingPayment,
  BillingRefund,
  BillingSubscription,
  Prisma,
} from '../../../database/prisma/generated/client';
import { BILLING_CURRENCY, type BillingIntervalValue } from '../../subscriptions/billing.constants';
import {
  overrideStatus,
  paymentDescription,
  type OverrideStatus,
} from '../../subscriptions/billing-views';
import { INTERVAL_FROM_DB } from '../../subscriptions/plan-views';

// Billing records as the console shows them: people by full name and photo, money in cents.

export const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  photoKey: true,
} as const satisfies Prisma.UserSelect;

export type Person = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

export interface UserRefView {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly photoUrl: string | null;
}

export type PhotoUrl = (key: string | null) => string | null;

export function userRef(person: Person | null, photoUrl: PhotoUrl): UserRefView | null {
  if (!person) return null;
  return {
    id: person.id,
    fullName: `${person.firstName} ${person.lastName}`.trim(),
    email: person.email,
    photoUrl: photoUrl(person.photoKey),
  };
}

const iso = (date: Date | null | undefined): string | null => date?.toISOString() ?? null;
const lower = <T extends string>(value: T): Lowercase<T> => value.toLowerCase() as Lowercase<T>;

export type SubscriptionWithParts = BillingSubscription & {
  readonly user: Person;
  readonly plan: { readonly id: string; readonly name: string };
};

export interface SubscriptionRowView {
  readonly id: string;
  readonly user: UserRefView | null;
  readonly plan: { readonly id: string; readonly name: string };
  readonly status: Lowercase<BillingSubscription['status']>;
  readonly interval: BillingIntervalValue;
  readonly amountCents: number;
  readonly currency: typeof BILLING_CURRENCY;
  readonly currentPeriodEnd: string | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly stripeSubscriptionId: string;
}

export function subscriptionRow(
  row: SubscriptionWithParts,
  photoUrl: PhotoUrl,
): SubscriptionRowView {
  return {
    id: row.id,
    user: userRef(row.user, photoUrl),
    plan: { id: row.plan.id, name: row.plan.name },
    status: lower(row.status),
    interval: INTERVAL_FROM_DB[row.interval],
    amountCents: row.amountCents,
    currency: BILLING_CURRENCY,
    currentPeriodEnd: iso(row.currentPeriodEnd),
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    startedAt: row.startedAt.toISOString(),
    endedAt: iso(row.endedAt),
    stripeSubscriptionId: row.stripeSubscriptionId,
  };
}

export type PaymentWithParts = BillingPayment & {
  readonly user: Person | null;
  readonly invoice:
    | (BillingInvoice & {
        readonly subscription: {
          readonly id: string;
          readonly interval: BillingSubscription['interval'];
          readonly plan: { readonly name: string };
        } | null;
      })
    | null;
};

export const PAYMENT_INCLUDE = {
  user: { select: PERSON_SELECT },
  invoice: {
    include: {
      subscription: { select: { id: true, interval: true, plan: { select: { name: true } } } },
    },
  },
} as const satisfies Prisma.BillingPaymentInclude;

export interface TransactionRowView {
  readonly id: string;
  readonly type: 'payment' | 'refund';
  readonly user: UserRefView | null;
  readonly amountCents: number;
  readonly currency: typeof BILLING_CURRENCY;
  readonly status: string;
  readonly description: string;
  readonly occurredAt: string;
  readonly paymentId: string;
}

export function describePayment(payment: PaymentWithParts): string {
  const subscription = payment.invoice?.subscription ?? null;
  return paymentDescription(subscription?.plan.name ?? null, subscription?.interval ?? null);
}

export function paymentRow(payment: PaymentWithParts, photoUrl: PhotoUrl): TransactionRowView {
  return {
    id: payment.id,
    type: 'payment',
    user: userRef(payment.user, photoUrl),
    amountCents: payment.amountCents,
    currency: BILLING_CURRENCY,
    status: lower(payment.status),
    description: describePayment(payment),
    occurredAt: payment.occurredAt.toISOString(),
    paymentId: payment.id,
  };
}

export function refundRow(
  refund: BillingRefund & { readonly payment: PaymentWithParts },
  photoUrl: PhotoUrl,
): TransactionRowView {
  return {
    id: refund.id,
    type: 'refund',
    user: userRef(refund.payment.user, photoUrl),
    amountCents: refund.amountCents,
    currency: BILLING_CURRENCY,
    status: lower(refund.status),
    description: `Refund for ${describePayment(refund.payment)}`,
    occurredAt: refund.createdAt.toISOString(),
    paymentId: refund.paymentId,
  };
}

export interface OverrideRowView {
  readonly id: string;
  readonly user: UserRefView | null;
  readonly plan: { readonly id: string; readonly name: string };
  readonly reason: string;
  readonly startsAt: string;
  readonly expiresAt: string | null;
  readonly endedAt: string | null;
  readonly grantedByName: string | null;
  readonly status: OverrideStatus;
}

export function overrideRow(
  row: BillingOverride & {
    readonly user: Person;
    readonly plan: { readonly id: string; readonly name: string };
  },
  photoUrl: PhotoUrl,
  now: Date,
): OverrideRowView {
  return {
    id: row.id,
    user: userRef(row.user, photoUrl),
    plan: { id: row.plan.id, name: row.plan.name },
    reason: row.reason,
    startsAt: row.startsAt.toISOString(),
    expiresAt: iso(row.expiresAt),
    endedAt: iso(row.endedAt),
    grantedByName: row.grantedByName,
    status: overrideStatus(row, now),
  };
}

/** Matches a candidate's first name, last name, full name or email. */
export function personSearch(search: string | undefined): Prisma.UserWhereInput | null {
  const words = (search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return null;
  return {
    AND: words.map((word) => ({
      OR: [
        { firstName: { contains: word, mode: 'insensitive' as const } },
        { lastName: { contains: word, mode: 'insensitive' as const } },
        { email: { contains: word, mode: 'insensitive' as const } },
      ],
    })),
  };
}
