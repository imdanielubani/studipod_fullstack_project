import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { BillingCheckout } from '../../modules/payments/billing-checkout.service';
import {
  BillingEntitlements,
  type PlanSource,
  type UsageView,
} from '../../modules/subscriptions/billing-entitlements.service';
import { BillingPlans } from '../../modules/subscriptions/billing-plans.service';
import { BillingSettingsService } from '../../modules/subscriptions/billing-settings.service';
import {
  BILLING_RULES as RULES,
  type BillingIntervalValue,
} from '../../modules/subscriptions/billing.constants';
import { paymentNotFound, planNotForSale } from '../../modules/subscriptions/billing.errors';
import {
  candidateInvoiceView,
  candidateSubscriptionView,
  type CandidateInvoiceView,
  type CandidateSubscriptionView,
  type PublicBillingSettings,
} from '../../modules/subscriptions/billing-views';
import { planView, type PlanView } from '../../modules/subscriptions/plan-views';
import { isUuid } from '../../modules/authentication/admin/account/uuid';
import { pageView, type Page } from '../../modules/resources/resource-library';

export interface MyBillingView {
  readonly plan: PlanView;
  readonly source: PlanSource;
  readonly subscription: CandidateSubscriptionView | null;
  readonly complimentary: { readonly expiresAt: string | null; readonly reason: string } | null;
  readonly usage: UsageView;
  readonly hasCustomer: boolean;
  readonly waitlistPlanKeys: readonly string[];
  readonly settings: PublicBillingSettings;
}

const INVOICE_INCLUDE = {
  payment: true,
  subscription: { select: { plan: { select: { name: true } } } },
} as const;

/** Webapp › Plan & billing, Compare plans, checkout and invoices. */
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: BillingPlans,
    private readonly entitlements: BillingEntitlements,
    private readonly settings: BillingSettingsService,
    private readonly checkout: BillingCheckout,
  ) {}

  async publicSettings(): Promise<PublicBillingSettings> {
    const row = await this.settings.row();
    return {
      currency: 'usd',
      showYearly: row.showYearly,
      trialDays: row.trialDays,
      paymentsEnabled: this.settings.paymentsEnabled(),
      supportEmail: row.supportEmail,
    };
  }

  async publicPlans(): Promise<{ plans: PlanView[]; settings: PublicBillingSettings }> {
    const [plans, settings] = await Promise.all([this.plans.visible(), this.publicSettings()]);
    return { plans: plans.map(planView), settings };
  }

  async me(userId: string, now = new Date()): Promise<MyBillingView> {
    const entitlement = await this.entitlements.refresh(userId, now);
    const [usage, customer, waitlist, settings, row] = await Promise.all([
      this.entitlements.usage(userId, now),
      this.prisma.billingCustomer.findUnique({ where: { userId }, select: { id: true } }),
      this.prisma.billingWaitlistEntry.findMany({
        where: { userId },
        select: { plan: { select: { key: true } } },
      }),
      this.publicSettings(),
      this.settings.row(),
    ]);
    // The paid subscription to show: the one in force, else the newest still open.
    const subscription =
      entitlement.subscription ??
      (await this.prisma.billingSubscription.findFirst({
        where: {
          userId,
          status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE', 'UNPAID', 'INCOMPLETE'] },
        },
        orderBy: { createdAt: 'desc' },
      }));
    return {
      plan: planView(entitlement.plan),
      source: entitlement.source,
      subscription: subscription
        ? candidateSubscriptionView(subscription, row.gracePeriodDays)
        : null,
      complimentary: entitlement.override
        ? {
            expiresAt: entitlement.override.expiresAt?.toISOString() ?? null,
            reason: entitlement.override.reason,
          }
        : null,
      usage,
      hasCustomer: customer !== null,
      waitlistPlanKeys: waitlist.map((entry) => entry.plan.key),
      settings,
    };
  }

  startCheckout(userId: string, planKey: string, interval: BillingIntervalValue) {
    return this.checkout.start(userId, planKey, interval);
  }

  async syncCheckout(
    userId: string,
    sessionId: string,
  ): Promise<MyBillingView & { checkoutStatus: string | null }> {
    const { checkoutStatus } = await this.checkout.syncSession(userId, sessionId);
    return { ...(await this.me(userId)), checkoutStatus };
  }

  portal(userId: string) {
    return this.checkout.portal(userId);
  }

  async invoices(
    userId: string,
    page = 1,
    pageSize: number = RULES.pageSize,
  ): Promise<Page<CandidateInvoiceView>> {
    const size = Math.min(Math.max(pageSize, 1), RULES.maxPageSize);
    const where = { userId, status: { not: 'DRAFT' as const } };
    const [rows, total] = await Promise.all([
      this.prisma.billingInvoice.findMany({
        where,
        include: INVOICE_INCLUDE,
        orderBy: { issuedAt: 'desc' },
        skip: (Math.max(page, 1) - 1) * size,
        take: size,
      }),
      this.prisma.billingInvoice.count({ where }),
    ]);
    return pageView(rows.map(candidateInvoiceView), Math.max(page, 1), size, total);
  }

  async invoice(userId: string, id: string): Promise<CandidateInvoiceView> {
    const row = isUuid(id)
      ? await this.prisma.billingInvoice.findFirst({
          where: { id, userId },
          include: INVOICE_INCLUDE,
        })
      : null;
    if (!row) throw paymentNotFound();
    return candidateInvoiceView(row);
  }

  async joinWaitlist(userId: string, planKey: string): Promise<{ planKey: string; joined: true }> {
    const plan = await this.plans.byKey(planKey);
    if (!plan.comingSoonLabel || !plan.isVisible) throw planNotForSale();
    await this.prisma.billingWaitlistEntry.upsert({
      where: { planId_userId: { planId: plan.id, userId } },
      create: { planId: plan.id, userId },
      update: {},
    });
    return { planKey: plan.key, joined: true };
  }
}
