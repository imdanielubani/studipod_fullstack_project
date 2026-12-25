import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type {
  BillingInvoice,
  BillingPaymentStatus,
  BillingSubscription,
} from '../../database/prisma/generated/client';
import { isUuid } from '../authentication/admin/account/uuid';
import { BillingEntitlements } from '../subscriptions/billing-entitlements.service';
import { BillingSettingsService } from '../subscriptions/billing-settings.service';
import { BillingNotices } from './billing-notices.service';
import type {
  ChargeFacts,
  InvoiceFacts,
  RefundFacts,
  SubscriptionFacts,
} from './stripe-event-parsers';

const DAY_MS = 24 * 60 * 60 * 1000;

export type SyncOutcome = 'applied' | 'stale' | 'unmatched';

/** The payment status from its amount and what was refunded. */
export function paymentStatusAfterRefunds(
  amountCents: number,
  refundedCents: number,
  base: BillingPaymentStatus,
): BillingPaymentStatus {
  if (base !== 'SUCCEEDED' && base !== 'REFUNDED' && base !== 'PARTIALLY_REFUNDED') return base;
  if (refundedCents <= 0) return 'SUCCEEDED';
  return refundedCents >= amountCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
}

/** Timeline entries for a change of a subscription. */
export function timelineKinds(
  before: Pick<BillingSubscription, 'status' | 'cancelAtPeriodEnd' | 'planId'> | null,
  after: Pick<BillingSubscription, 'status' | 'cancelAtPeriodEnd' | 'planId'>,
): string[] {
  if (!before) return after.status === 'CANCELED' ? ['started', 'ended'] : ['started'];
  const kinds: string[] = [];
  if (before.planId !== after.planId) kinds.push('plan_changed');
  if (!before.cancelAtPeriodEnd && after.cancelAtPeriodEnd && after.status !== 'CANCELED') {
    kinds.push('cancel_scheduled');
  }
  if (before.cancelAtPeriodEnd && !after.cancelAtPeriodEnd && after.status !== 'CANCELED') {
    kinds.push('resumed');
  }
  if (before.status === 'PAST_DUE' && after.status === 'ACTIVE') kinds.push('recovered');
  if (before.status !== 'CANCELED' && after.status === 'CANCELED') kinds.push('ended');
  return kinds;
}

const hasSucceeded = (status: BillingPaymentStatus | undefined): boolean =>
  status !== undefined && status !== 'FAILED' && status !== 'PENDING';

const fullName = (user: { firstName: string; lastName: string } | null): string =>
  user ? `${user.firstName} ${user.lastName}`.trim() : 'a candidate';

/**
 * Applies what Stripe says to the billing tables: subscriptions (newer events win; an older
 * one arriving late is ignored), invoices, payments and refunds. Every write is an upsert
 * by the Stripe id, so the same fact applied twice changes nothing. Keeps each candidate's
 * plan in step and sends the receipts and notices.
 */
@Injectable()
export class BillingSync {
  private readonly logger = new Logger(BillingSync.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: BillingEntitlements,
    private readonly settings: BillingSettingsService,
    private readonly notices: BillingNotices,
  ) {}

  /** Links a Stripe customer to a candidate (from Checkout). */
  async linkCustomer(userId: string, customerId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return;
    await this.prisma.billingCustomer.upsert({
      where: { userId },
      create: { userId, stripeCustomerId: customerId },
      update: {},
    });
  }

  async userForCustomer(customerId: string | null): Promise<string | null> {
    if (!customerId) return null;
    const row = await this.prisma.billingCustomer.findUnique({
      where: { stripeCustomerId: customerId },
      select: { userId: true },
    });
    return row?.userId ?? null;
  }

  async applySubscription(
    facts: SubscriptionFacts,
    eventAt: Date,
    administratorId: string | null = null,
    note: string | null = null,
  ): Promise<SyncOutcome> {
    const existing = await this.prisma.billingSubscription.findUnique({
      where: { stripeSubscriptionId: facts.stripeSubscriptionId },
    });
    if (existing?.lastEventAt && eventAt < existing.lastEventAt) return 'stale';
    const userId =
      existing?.userId ??
      (await this.userForCustomer(facts.customerId)) ??
      (await this.userById(facts.userId));
    if (!userId) {
      this.logger.warn(`Subscription ${facts.stripeSubscriptionId}: no candidate found`);
      return 'unmatched';
    }
    const price = facts.stripePriceId
      ? await this.prisma.billingPlanPrice.findUnique({
          where: { stripePriceId: facts.stripePriceId },
        })
      : null;
    const planId = price?.planId ?? (await this.planById(facts.planId)) ?? existing?.planId;
    if (!planId) {
      this.logger.warn(`Subscription ${facts.stripeSubscriptionId}: no plan for its price`);
      return 'unmatched';
    }
    if (facts.customerId) await this.linkCustomer(userId, facts.customerId);
    const pastDueSince = facts.status === 'PAST_DUE' ? (existing?.pastDueSince ?? eventAt) : null;
    const data = {
      planId,
      priceId: price?.id ?? existing?.priceId ?? null,
      status: facts.status,
      interval: facts.interval,
      amountCents: facts.amountCents,
      currency: facts.currency,
      currentPeriodStart: facts.currentPeriodStart,
      currentPeriodEnd: facts.currentPeriodEnd,
      cancelAtPeriodEnd: facts.status === 'CANCELED' ? false : facts.cancelAtPeriodEnd,
      canceledAt: facts.canceledAt,
      endedAt: facts.endedAt ?? (facts.status === 'CANCELED' ? eventAt : null),
      trialEnd: facts.trialEnd,
      pastDueSince,
      lastEventAt: eventAt,
    };
    const saved = await this.prisma.billingSubscription.upsert({
      where: { stripeSubscriptionId: facts.stripeSubscriptionId },
      create: {
        ...data,
        userId,
        stripeSubscriptionId: facts.stripeSubscriptionId,
        startedAt: facts.startedAt ?? eventAt,
      },
      update: data,
    });
    const kinds = timelineKinds(existing, saved);
    if (kinds.length > 0) {
      await this.prisma.billingSubscriptionEvent.createMany({
        data: kinds.map((kind) => ({
          subscriptionId: saved.id,
          kind,
          administratorId,
          note,
        })),
      });
    }
    await this.prisma.billingInvoice.updateMany({
      where: { stripeSubscriptionId: facts.stripeSubscriptionId, subscriptionId: null },
      data: { subscriptionId: saved.id },
    });
    await this.entitlements.refresh(userId);
    if (kinds.includes('ended')) {
      const plan = await this.prisma.billingPlan.findUnique({ where: { id: planId } });
      await this.notices.ended({
        userId,
        planName: plan?.name ?? 'Your plan',
        endedAt: saved.endedAt ?? eventAt,
      });
    }
    return 'applied';
  }

  async applyInvoice(facts: InvoiceFacts, eventType: string): Promise<SyncOutcome> {
    const existing = await this.prisma.billingInvoice.findUnique({
      where: { stripeInvoiceId: facts.stripeInvoiceId },
      include: { payment: true },
    });
    const userId = existing?.userId ?? (await this.userForCustomer(facts.customerId));
    if (!userId && !existing) {
      this.logger.warn(`Invoice ${facts.stripeInvoiceId}: no candidate found`);
      return 'unmatched';
    }
    const subscription = facts.stripeSubscriptionId
      ? await this.prisma.billingSubscription.findUnique({
          where: { stripeSubscriptionId: facts.stripeSubscriptionId },
          include: { plan: true },
        })
      : null;
    // A paid invoice never goes back to open because an older event came late.
    const status = existing?.status === 'PAID' && facts.status !== 'VOID' ? 'PAID' : facts.status;
    const data = {
      userId,
      subscriptionId: subscription?.id ?? existing?.subscriptionId ?? null,
      stripeSubscriptionId: facts.stripeSubscriptionId,
      number: facts.number,
      status,
      amountDueCents: facts.amountDueCents,
      amountPaidCents: Math.max(facts.amountPaidCents, existing?.amountPaidCents ?? 0),
      currency: facts.currency,
      hostedInvoiceUrl: facts.hostedInvoiceUrl,
      invoicePdfUrl: facts.invoicePdfUrl,
      periodStart: facts.periodStart,
      periodEnd: facts.periodEnd,
      issuedAt: facts.issuedAt,
      paidAt: facts.paidAt ?? existing?.paidAt ?? null,
    };
    const invoice = await this.prisma.billingInvoice.upsert({
      where: { stripeInvoiceId: facts.stripeInvoiceId },
      create: { ...data, stripeInvoiceId: facts.stripeInvoiceId },
      update: data,
    });
    const failed = eventType === 'invoice.payment_failed';
    const paid = status === 'PAID';
    if ((failed || paid) && facts.amountDueCents > 0 && userId) {
      await this.applyInvoicePayment(invoice, facts, failed ? 'FAILED' : 'SUCCEEDED', {
        userId,
        planName: subscription?.plan.name ?? 'your plan',
        subscription,
        hadSucceeded: hasSucceeded(existing?.payment?.status),
      });
    }
    if (
      paid &&
      subscription &&
      existing?.status !== 'PAID' &&
      facts.billingReason === 'subscription_cycle'
    ) {
      await this.prisma.billingSubscriptionEvent.create({
        data: { subscriptionId: subscription.id, kind: 'renewed' },
      });
    }
    return 'applied';
  }

  private async applyInvoicePayment(
    invoice: BillingInvoice,
    facts: InvoiceFacts,
    outcome: 'SUCCEEDED' | 'FAILED',
    context: {
      userId: string;
      planName: string;
      subscription: BillingSubscription | null;
      hadSucceeded: boolean;
    },
  ): Promise<void> {
    const existing = await this.prisma.billingPayment.findUnique({
      where: { invoiceId: invoice.id },
    });
    // A succeeded payment stays succeeded (or refunded) when a failure event arrives late.
    if (
      outcome === 'FAILED' &&
      existing &&
      existing.status !== 'FAILED' &&
      existing.status !== 'PENDING'
    ) {
      return;
    }
    const amountCents =
      outcome === 'SUCCEEDED'
        ? invoice.amountPaidCents || facts.amountDueCents
        : facts.amountDueCents;
    const status =
      outcome === 'SUCCEEDED'
        ? paymentStatusAfterRefunds(amountCents, existing?.amountRefundedCents ?? 0, 'SUCCEEDED')
        : 'FAILED';
    const paymentIntentId = facts.paymentIntentId ?? existing?.stripePaymentIntentId ?? null;
    const payment = await this.prisma.billingPayment.upsert({
      where: { invoiceId: invoice.id },
      create: {
        userId: context.userId,
        invoiceId: invoice.id,
        stripePaymentIntentId: await this.freePaymentIntent(paymentIntentId, invoice.id),
        amountCents,
        status,
        failureMessage:
          outcome === 'FAILED' ? (facts.failureMessage ?? 'The card was declined.') : null,
        occurredAt: facts.paidAt ?? new Date(),
      },
      update: {
        amountCents,
        status,
        ...(paymentIntentId && !existing?.stripePaymentIntentId
          ? { stripePaymentIntentId: await this.freePaymentIntent(paymentIntentId, invoice.id) }
          : {}),
        failureMessage:
          outcome === 'FAILED'
            ? (facts.failureMessage ?? existing?.failureMessage ?? 'The card was declined.')
            : null,
        occurredAt: facts.paidAt ?? existing?.occurredAt ?? new Date(),
      },
    });
    const wasFailed = existing?.status === 'FAILED';
    if (outcome === 'FAILED' && !wasFailed) {
      const settings = await this.settings.row();
      const since = context.subscription?.pastDueSince ?? new Date();
      if (context.subscription) {
        await this.prisma.billingSubscriptionEvent.create({
          data: { subscriptionId: context.subscription.id, kind: 'payment_failed' },
        });
      }
      const person = await this.prisma.user.findUnique({
        where: { id: context.userId },
        select: { firstName: true, lastName: true },
      });
      await this.notices.paymentFailed({
        userId: context.userId,
        paymentId: payment.id,
        invoiceId: invoice.id,
        planName: context.planName,
        amountCents,
        graceEndsAt: new Date(since.getTime() + settings.gracePeriodDays * DAY_MS),
        personName: fullName(person),
      });
    }
    if (outcome === 'SUCCEEDED' && !context.hadSucceeded) {
      await this.notices.receipt({
        userId: context.userId,
        invoiceId: invoice.id,
        planName: context.planName,
        amountCents,
        paidAt: facts.paidAt ?? new Date(),
      });
    }
  }

  /** invoice_payment.paid and charges: which Stripe payment belongs to an invoice. */
  async linkPaymentIntent(stripeInvoiceId: string, paymentIntentId: string): Promise<void> {
    const invoice = await this.prisma.billingInvoice.findUnique({
      where: { stripeInvoiceId },
      select: { id: true },
    });
    if (!invoice) return;
    const free = await this.freePaymentIntent(paymentIntentId, invoice.id);
    if (!free) return;
    await this.prisma.billingPayment.updateMany({
      where: { invoiceId: invoice.id, stripePaymentIntentId: null },
      data: { stripePaymentIntentId: free },
    });
  }

  async applyCharge(facts: ChargeFacts): Promise<void> {
    if (facts.invoiceId && facts.paymentIntentId) {
      await this.linkPaymentIntent(facts.invoiceId, facts.paymentIntentId);
    }
    if (!facts.paymentIntentId) return;
    const payment = await this.prisma.billingPayment.findUnique({
      where: { stripePaymentIntentId: facts.paymentIntentId },
    });
    if (!payment) return;
    await this.prisma.billingPayment.update({
      where: { id: payment.id },
      data: {
        ...(facts.cardBrand ? { cardBrand: facts.cardBrand } : {}),
        ...(facts.cardLast4 ? { cardLast4: facts.cardLast4 } : {}),
      },
    });
    for (const refund of facts.refunds) await this.applyRefund(refund);
  }

  /**
   * A refund from the console or the Stripe dashboard. Returns the payment id, or null when
   * the payment isn't known yet.
   */
  async applyRefund(
    facts: RefundFacts,
    extra: { administratorId?: string; reason?: string } = {},
  ): Promise<string | null> {
    const existing = await this.prisma.billingRefund.findUnique({
      where: { stripeRefundId: facts.stripeRefundId },
    });
    const payment = existing
      ? await this.prisma.billingPayment.findUnique({ where: { id: existing.paymentId } })
      : facts.paymentIntentId
        ? await this.prisma.billingPayment.findUnique({
            where: { stripePaymentIntentId: facts.paymentIntentId },
          })
        : null;
    if (!payment) {
      this.logger.warn(`Refund ${facts.stripeRefundId}: its payment isn't known`);
      return null;
    }
    await this.prisma.billingRefund.upsert({
      where: { stripeRefundId: facts.stripeRefundId },
      create: {
        paymentId: payment.id,
        stripeRefundId: facts.stripeRefundId,
        amountCents: facts.amountCents,
        status: facts.status,
        reason: extra.reason ?? null,
        administratorId: extra.administratorId ?? null,
      },
      update: { status: facts.status, amountCents: facts.amountCents },
    });
    const refunded = await this.prisma.billingRefund.aggregate({
      where: { paymentId: payment.id, status: 'SUCCEEDED' },
      _sum: { amountCents: true },
    });
    const total = refunded._sum.amountCents ?? 0;
    await this.prisma.billingPayment.update({
      where: { id: payment.id },
      data: {
        amountRefundedCents: total,
        status: paymentStatusAfterRefunds(payment.amountCents, total, payment.status),
      },
    });
    if (
      !existing &&
      !extra.administratorId &&
      facts.status !== 'FAILED' &&
      facts.status !== 'CANCELED'
    ) {
      const person = payment.userId
        ? await this.prisma.user.findUnique({
            where: { id: payment.userId },
            select: { firstName: true, lastName: true },
          })
        : null;
      await this.notices.refunded({
        paymentId: payment.id,
        amountCents: facts.amountCents,
        personName: fullName(person),
        administratorName: null,
      });
    }
    return payment.id;
  }

  /** A payment intent id unless another payment row already holds it. */
  private async freePaymentIntent(id: string | null, invoiceId: string): Promise<string | null> {
    if (!id) return null;
    const holder = await this.prisma.billingPayment.findUnique({
      where: { stripePaymentIntentId: id },
      select: { invoiceId: true },
    });
    return !holder || holder.invoiceId === invoiceId ? id : null;
  }

  private async userById(id: string | null): Promise<string | null> {
    if (!id || !isUuid(id)) return null;
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    return user?.id ?? null;
  }

  private async planById(id: string | null): Promise<string | null> {
    if (!id || !isUuid(id)) return null;
    const plan = await this.prisma.billingPlan.findUnique({ where: { id }, select: { id: true } });
    return plan?.id ?? null;
  }
}
