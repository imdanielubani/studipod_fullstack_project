import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import { StripeGateway } from '../../integrations/stripe/stripe-gateway';
import { BillingPlans } from '../subscriptions/billing-plans.service';
import { BillingSettingsService } from '../subscriptions/billing-settings.service';
import {
  BILLING_RETURN_PATHS,
  type BillingIntervalValue,
} from '../subscriptions/billing.constants';
import {
  alreadySubscribed,
  billingUserNotFound,
  noCustomer,
  paymentsNotSetUp,
  planNotForSale,
  stripeFailed,
  subscriptionNotFound,
} from '../subscriptions/billing.errors';
import { currentPrice, isForSale } from '../subscriptions/plan-views';
import { BillingSync } from './billing-sync.service';
import { subscriptionFacts } from './stripe-event-parsers';

const OPEN_STATUSES = ['ACTIVE', 'TRIALING', 'PAST_DUE', 'UNPAID', 'INCOMPLETE', 'PAUSED'] as const;

/**
 * Paying: Stripe Checkout to subscribe, the Customer Portal for cards, invoices, cancelling
 * and switching between monthly and yearly. Card details stay with Stripe.
 */
@Injectable()
export class BillingCheckout {
  private readonly logger = new Logger(BillingCheckout.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeGateway,
    private readonly plans: BillingPlans,
    private readonly settings: BillingSettingsService,
    private readonly sync: BillingSync,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {}

  async start(
    userId: string,
    planKey: string,
    interval: BillingIntervalValue,
  ): Promise<{ url: string }> {
    if (!this.stripe.isConfigured()) throw paymentsNotSetUp();
    const [plan, settings] = await Promise.all([this.plans.byKey(planKey), this.settings.row()]);
    if (!plan.isVisible || !isForSale(plan) || !currentPrice(plan, interval))
      throw planNotForSale();
    if (interval === 'year' && !settings.showYearly) throw planNotForSale();
    const open = await this.prisma.billingSubscription.count({
      where: { userId, status: { in: [...OPEN_STATUSES] } },
    });
    if (open > 0) throw alreadySubscribed();
    const priceId = await this.plans.ensureStripePrice(plan, interval);
    const customerId = await this.customerFor(userId);
    const hadOne = await this.prisma.billingSubscription.count({ where: { userId } });
    try {
      const session = await this.stripe.createCheckoutSession({
        customerId,
        priceId,
        userId,
        planId: plan.id,
        successUrl: `${this.webapp()}${BILLING_RETURN_PATHS.success}?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${this.webapp()}${BILLING_RETURN_PATHS.cancelled}`,
        trialDays: hadOne === 0 ? settings.trialDays : 0,
      });
      if (!session.url) throw new Error('Checkout returned no URL');
      return { url: session.url };
    } catch (error: unknown) {
      this.logger.error(`Checkout not started for ${userId}: ${describe(error)}`);
      throw stripeFailed();
    }
  }

  async portal(userId: string): Promise<{ url: string }> {
    if (!this.stripe.isConfigured()) throw paymentsNotSetUp();
    const customer = await this.prisma.billingCustomer.findUnique({ where: { userId } });
    if (!customer) throw noCustomer();
    try {
      const url = await this.stripe.createPortalSession(
        customer.stripeCustomerId,
        `${this.webapp()}${BILLING_RETURN_PATHS.portal}`,
      );
      return { url };
    } catch (error: unknown) {
      this.logger.error(`Portal not opened for ${userId}: ${describe(error)}`);
      throw stripeFailed();
    }
  }

  /**
   * The success page: reads the Checkout session and its subscription from Stripe and
   * applies them now, so the page doesn't wait for the webhook.
   */
  async syncSession(userId: string, sessionId: string): Promise<{ checkoutStatus: string | null }> {
    if (!this.stripe.isConfigured()) throw paymentsNotSetUp();
    let session;
    try {
      session = await this.stripe.retrieveCheckoutSession(sessionId);
    } catch {
      throw subscriptionNotFound();
    }
    if (session.userId !== userId) throw subscriptionNotFound();
    if (session.customerId) await this.sync.linkCustomer(userId, session.customerId);
    if (session.subscriptionId) {
      try {
        const facts = subscriptionFacts(
          await this.stripe.retrieveSubscription(session.subscriptionId),
        );
        if (facts) await this.sync.applySubscription(facts, new Date());
      } catch (error: unknown) {
        this.logger.warn(`Subscription for session ${sessionId} not synced: ${describe(error)}`);
      }
    }
    return { checkoutStatus: session.status };
  }

  private async customerFor(userId: string): Promise<string> {
    const existing = await this.prisma.billingCustomer.findUnique({ where: { userId } });
    if (existing) return existing.stripeCustomerId;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, firstName: true, lastName: true },
    });
    if (!user) throw billingUserNotFound();
    let customerId: string;
    try {
      customerId = await this.stripe.createCustomer({
        email: user.email,
        name: `${user.firstName} ${user.lastName}`.trim(),
        userId,
      });
    } catch (error: unknown) {
      this.logger.error(`Stripe customer not created for ${userId}: ${describe(error)}`);
      throw stripeFailed();
    }
    await this.sync.linkCustomer(userId, customerId);
    return customerId;
  }

  private webapp(): string {
    return this.app.webappUrl.replace(/\/+$/, '');
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
