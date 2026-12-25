import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { BillingSubscriptionStatus, Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { StripeGateway } from '../../../integrations/stripe/stripe-gateway';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { BillingSync } from '../../payments/billing-sync.service';
import { subscriptionFacts } from '../../payments/stripe-event-parsers';
import { monthlyCents } from '../../subscriptions/billing-money';
import {
  BillingSettingsService,
  type StripeStatusView,
} from '../../subscriptions/billing-settings.service';
import {
  BILLING_AUDIT as AUDIT,
  BILLING_RULES as RULES,
} from '../../subscriptions/billing.constants';
import {
  invalidBillingState,
  paymentsNotSetUp,
  stripeFailed,
  subscriptionNotFound,
} from '../../subscriptions/billing.errors';
import {
  graceEndsAt,
  invoiceRowView,
  type InvoiceRowView,
} from '../../subscriptions/billing-views';
import { pageView, type Page } from '../../resources/resource-library';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  PAYMENT_INCLUDE,
  PERSON_SELECT,
  paymentRow,
  personSearch,
  refundRow,
  subscriptionRow,
  type SubscriptionRowView,
  type TransactionRowView,
} from './admin-billing.views';

const LIVE: BillingSubscriptionStatus[] = ['ACTIVE', 'TRIALING', 'PAST_DUE'];
const SUBSCRIPTION_INCLUDE = {
  user: { select: PERSON_SELECT },
  plan: { select: { id: true, name: true } },
} as const;

export interface BillingOverviewView {
  readonly generatedAt: string;
  readonly currency: 'usd';
  readonly mrrCents: number;
  readonly activeSubscriptions: number;
  readonly trialing: number;
  readonly pastDue: number;
  readonly newThisMonth: number;
  readonly cancelledThisMonth: number;
  readonly revenueThisMonthCents: number;
  readonly refundsThisMonthCents: number;
  readonly failedPaymentsThisMonth: number;
  readonly revenueByMonth: readonly {
    readonly month: string;
    readonly revenueCents: number;
    readonly refundsCents: number;
  }[];
  readonly recentTransactions: readonly TransactionRowView[];
  readonly stripe: StripeStatusView;
}

export interface SubscriptionDetailView extends SubscriptionRowView {
  readonly canceledAt: string | null;
  readonly trialEnd: string | null;
  readonly pastDueSince: string | null;
  readonly graceEndsAt: string | null;
  readonly timeline: readonly {
    readonly id: string;
    readonly kind: string;
    readonly note: string | null;
    readonly administratorName: string | null;
    readonly createdAt: string;
  }[];
  readonly invoices: readonly InvoiceRowView[];
}

export interface SubscriptionQuery {
  readonly status?: string;
  readonly planId?: string;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

const monthStart = (now: Date, back = 0): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
const monthKey = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

/** Revenue and refunds by month, oldest first, for the last `months` months. */
export function revenueByMonth(
  now: Date,
  months: number,
  payments: readonly { occurredAt: Date; amountCents: number }[],
  refunds: readonly { createdAt: Date; amountCents: number }[],
): { month: string; revenueCents: number; refundsCents: number }[] {
  const buckets = Array.from({ length: months }, (_, index) => ({
    month: monthKey(monthStart(now, months - 1 - index)),
    revenueCents: 0,
    refundsCents: 0,
  }));
  const byKey = new Map(buckets.map((bucket) => [bucket.month, bucket]));
  for (const payment of payments) {
    const bucket = byKey.get(monthKey(payment.occurredAt));
    if (bucket) bucket.revenueCents += payment.amountCents;
  }
  for (const refund of refunds) {
    const bucket = byKey.get(monthKey(refund.createdAt));
    if (bucket) bucket.refundsCents += refund.amountCents;
  }
  return buckets;
}

/**
 * Billing › Overview and Subscriptions in the console: real figures from the billing tables
 * (kept in step by Stripe's webhooks), and cancelling at period end or resuming through Stripe.
 */
@Injectable()
export class AdminBillingService {
  private readonly logger = new Logger(AdminBillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly stripe: StripeGateway,
    private readonly settings: BillingSettingsService,
    private readonly sync: BillingSync,
    private readonly audit: AuditLogService,
  ) {}

  private photo = (key: string | null) => this.storage.publicUrlOrNull(key);

  /** Monthly recurring revenue (yearly prices count a twelfth) and live subscriptions. */
  async recurring(): Promise<{ mrrCents: number; active: number }> {
    const rows = await this.prisma.billingSubscription.findMany({
      where: { status: { in: ['ACTIVE', 'PAST_DUE'] } },
      select: { amountCents: true, interval: true },
    });
    const mrrCents = rows.reduce(
      (sum, row) => sum + monthlyCents(row.amountCents, row.interval),
      0,
    );
    const active = await this.prisma.billingSubscription.count({ where: { status: { in: LIVE } } });
    return { mrrCents, active };
  }

  async recentPayments(limit: number = RULES.recentPayments): Promise<TransactionRowView[]> {
    const rows = await this.prisma.billingPayment.findMany({
      include: PAYMENT_INCLUDE,
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
    return rows.map((row) => paymentRow(row, this.photo));
  }

  async overview(now = new Date()): Promise<BillingOverviewView> {
    const since = monthStart(now);
    const chartFrom = monthStart(now, RULES.chartMonths - 1);
    const [
      recurring,
      trialing,
      pastDue,
      created,
      cancelled,
      payments,
      refunds,
      failed,
      recent,
      stripe,
    ] = await Promise.all([
      this.recurring(),
      this.prisma.billingSubscription.count({ where: { status: 'TRIALING' } }),
      this.prisma.billingSubscription.count({ where: { status: 'PAST_DUE' } }),
      this.prisma.billingSubscription.count({ where: { startedAt: { gte: since } } }),
      this.prisma.billingSubscription.count({
        where: { status: 'CANCELED', endedAt: { gte: since } },
      }),
      this.prisma.billingPayment.findMany({
        where: {
          occurredAt: { gte: chartFrom },
          status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
        },
        select: { occurredAt: true, amountCents: true },
      }),
      this.prisma.billingRefund.findMany({
        where: { createdAt: { gte: chartFrom }, status: 'SUCCEEDED' },
        select: { createdAt: true, amountCents: true },
      }),
      this.prisma.billingPayment.count({ where: { status: 'FAILED', occurredAt: { gte: since } } }),
      this.recentTransactions(),
      this.settings.stripeStatus(),
    ]);
    const chart = revenueByMonth(now, RULES.chartMonths, payments, refunds);
    const thisMonth = chart.at(-1);
    return {
      generatedAt: now.toISOString(),
      currency: 'usd',
      mrrCents: recurring.mrrCents,
      activeSubscriptions: recurring.active,
      trialing,
      pastDue,
      newThisMonth: created,
      cancelledThisMonth: cancelled,
      revenueThisMonthCents: thisMonth?.revenueCents ?? 0,
      refundsThisMonthCents: thisMonth?.refundsCents ?? 0,
      failedPaymentsThisMonth: failed,
      revenueByMonth: chart,
      recentTransactions: recent,
      stripe,
    };
  }

  /** Payments and refunds together, newest first. */
  private async recentTransactions(): Promise<TransactionRowView[]> {
    const [payments, refunds] = await Promise.all([
      this.recentPayments(),
      this.prisma.billingRefund.findMany({
        include: { payment: { include: PAYMENT_INCLUDE } },
        orderBy: { createdAt: 'desc' },
        take: RULES.recentPayments,
      }),
    ]);
    return [...payments, ...refunds.map((row) => refundRow(row, this.photo))]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, RULES.recentPayments);
  }

  async subscriptions(
    query: SubscriptionQuery,
  ): Promise<Page<SubscriptionRowView> & { counts: Record<string, number> }> {
    const page = Math.max(query.page ?? 1, 1);
    const pageSize = Math.min(Math.max(query.pageSize ?? RULES.pageSize, 1), RULES.maxPageSize);
    const person = personSearch(query.search);
    const base: Prisma.BillingSubscriptionWhereInput = {
      ...(query.planId && isUuid(query.planId) ? { planId: query.planId } : {}),
      ...(person ? { user: person } : {}),
    };
    const status =
      query.status && query.status !== 'all'
        ? (query.status.toUpperCase() as BillingSubscriptionStatus)
        : undefined;
    const where = { ...base, ...(status ? { status } : {}) };
    const [rows, total, grouped, all] = await Promise.all([
      this.prisma.billingSubscription.findMany({
        where,
        include: SUBSCRIPTION_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.billingSubscription.count({ where }),
      this.prisma.billingSubscription.groupBy({
        by: ['status'],
        where: base,
        _count: { _all: true },
      }),
      this.prisma.billingSubscription.count({ where: base }),
    ]);
    const counted = (value: BillingSubscriptionStatus) =>
      grouped.find((row) => row.status === value)?._count._all ?? 0;
    return {
      ...pageView(
        rows.map((row) => subscriptionRow(row, this.photo)),
        page,
        pageSize,
        total,
      ),
      counts: {
        all,
        active: counted('ACTIVE'),
        trialing: counted('TRIALING'),
        past_due: counted('PAST_DUE'),
        canceled: counted('CANCELED'),
      },
    };
  }

  async subscription(id: string): Promise<SubscriptionDetailView> {
    const row = isUuid(id)
      ? await this.prisma.billingSubscription.findUnique({
          where: { id },
          include: {
            ...SUBSCRIPTION_INCLUDE,
            events: { orderBy: { createdAt: 'desc' } },
            invoices: { orderBy: { issuedAt: 'desc' }, take: 24 },
          },
        })
      : null;
    if (!row) throw subscriptionNotFound();
    const settings = await this.settings.row();
    const adminIds = [
      ...new Set(row.events.map((event) => event.administratorId).filter((v): v is string => !!v)),
    ];
    const admins = adminIds.length
      ? await this.prisma.administrator.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const nameOf = (adminId: string | null) => {
      const admin = admins.find((entry) => entry.id === adminId);
      return admin ? `${admin.firstName} ${admin.lastName}`.trim() : null;
    };
    return {
      ...subscriptionRow(row, this.photo),
      canceledAt: row.canceledAt?.toISOString() ?? null,
      trialEnd: row.trialEnd?.toISOString() ?? null,
      pastDueSince: row.pastDueSince?.toISOString() ?? null,
      graceEndsAt: graceEndsAt(row, settings.gracePeriodDays)?.toISOString() ?? null,
      timeline: row.events.map((event) => ({
        id: event.id,
        kind: event.kind,
        note: event.note,
        administratorName: nameOf(event.administratorId),
        createdAt: event.createdAt.toISOString(),
      })),
      invoices: row.invoices.map(invoiceRowView),
    };
  }

  /** Cancel at the end of the paid period (true) or keep renewing (false), in Stripe. */
  async setCancel(
    admin: AuthenticatedAdministrator,
    id: string,
    cancel: boolean,
    reason: string,
    context: RequestContext,
  ): Promise<SubscriptionDetailView> {
    const row = isUuid(id)
      ? await this.prisma.billingSubscription.findUnique({ where: { id } })
      : null;
    if (!row) throw subscriptionNotFound();
    if (row.status === 'CANCELED' || row.status === 'INCOMPLETE_EXPIRED') {
      throw invalidBillingState('This subscription has already ended.');
    }
    if (row.cancelAtPeriodEnd === cancel) {
      throw invalidBillingState(
        cancel ? 'This subscription is already set to end.' : 'This subscription already renews.',
      );
    }
    if (!this.stripe.isConfigured()) throw paymentsNotSetUp();
    let updated;
    try {
      updated = await this.stripe.setCancelAtPeriodEnd(row.stripeSubscriptionId, cancel);
    } catch (error: unknown) {
      this.logger.error(
        `Subscription ${row.id} not changed in Stripe: ${error instanceof Error ? error.message : error}`,
      );
      throw stripeFailed();
    }
    const facts = subscriptionFacts(updated);
    if (facts) await this.sync.applySubscription(facts, new Date(), admin.id, reason.trim());
    await this.audit.record({
      action: cancel ? AUDIT.subscriptionCancelled : AUDIT.subscriptionResumed,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { subscriptionId: row.id, userId: row.userId, reason: reason.trim() },
    });
    return this.subscription(id);
  }

  /** Users › a profile › Plan: what they're on, how, and their recent payments. */
  async userBilling(userId: string): Promise<{
    readonly subscriptions: SubscriptionRowView[];
    readonly recentPayments: TransactionRowView[];
  }> {
    const [subscriptions, payments] = await Promise.all([
      this.prisma.billingSubscription.findMany({
        where: { userId },
        include: SUBSCRIPTION_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.billingPayment.findMany({
        where: { userId },
        include: PAYMENT_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        take: RULES.recentPayments,
      }),
    ]);
    return {
      subscriptions: subscriptions.map((row) => subscriptionRow(row, this.photo)),
      recentPayments: payments.map((row) => paymentRow(row, this.photo)),
    };
  }
}
