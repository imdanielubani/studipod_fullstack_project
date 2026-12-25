import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { StripeGateway } from '../../integrations/stripe/stripe-gateway';
import type { BillingIntervalValue } from './billing.constants';
import { planNotFound, stripeFailed } from './billing.errors';
import { BillingSettingsService } from './billing-settings.service';
import { PLAN_INCLUDE, currentPrice, type PlanRow } from './plan-views';

/**
 * The plans table: reads for the webapp, admin and limits, and the Stripe product and prices
 * behind each plan. Stripe prices are created when keys are set: right after an
 * administrator saves a price, or at the first checkout for a price saved before keys.
 */
@Injectable()
export class BillingPlans {
  private readonly logger = new Logger(BillingPlans.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeGateway,
    private readonly settings: BillingSettingsService,
  ) {}

  all(): Promise<PlanRow[]> {
    return this.prisma.billingPlan.findMany({
      include: PLAN_INCLUDE,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async visible(): Promise<PlanRow[]> {
    return (await this.all()).filter((plan) => plan.isVisible);
  }

  async byId(id: string): Promise<PlanRow> {
    const plan = await this.prisma.billingPlan.findUnique({ where: { id }, include: PLAN_INCLUDE });
    if (!plan) throw planNotFound();
    return plan;
  }

  async byKey(key: string): Promise<PlanRow> {
    const plan = await this.prisma.billingPlan.findUnique({
      where: { key },
      include: PLAN_INCLUDE,
    });
    if (!plan) throw planNotFound();
    return plan;
  }

  /** The plan everyone has without paying (Free). */
  async defaultPlan(): Promise<PlanRow> {
    const plan = await this.prisma.billingPlan.findFirst({
      where: { isDefault: true },
      include: PLAN_INCLUDE,
    });
    if (!plan) throw planNotFound();
    return plan;
  }

  /** The Stripe price for a plan's current price, created in Stripe if it isn't there yet. */
  async ensureStripePrice(plan: PlanRow, interval: BillingIntervalValue): Promise<string> {
    const price = currentPrice(plan, interval);
    if (!price) throw planNotFound();
    if (price.stripePriceId) return price.stripePriceId;
    try {
      const productId = await this.ensureProduct(plan);
      const stripePriceId = await this.stripe.createPrice({
        productId,
        amountCents: price.amountCents,
        interval,
        planId: plan.id,
      });
      await this.prisma.billingPlanPrice.update({
        where: { id: price.id },
        data: { stripePriceId },
      });
      return stripePriceId;
    } catch (error: unknown) {
      this.logger.error(`Stripe price for plan ${plan.key} not created: ${describe(error)}`);
      throw stripeFailed();
    }
  }

  /**
   * After an administrator's change: keeps the Stripe product's name in step and creates the
   * missing prices. Never fails the change; whatever is left is created at checkout.
   */
  async syncToStripe(planId: string): Promise<void> {
    if (!this.stripe.isConfigured()) return;
    try {
      const plan = await this.byId(planId);
      if (plan.isDefault) return;
      if (plan.stripeProductId) {
        await this.stripe.updateProduct(plan.stripeProductId, {
          name: plan.name,
          description: plan.description,
        });
      }
      for (const interval of ['month', 'year'] as const) {
        if (currentPrice(plan, interval)) await this.ensureStripePrice(plan, interval);
      }
    } catch (error: unknown) {
      this.logger.warn(`Plan ${planId} not synced to Stripe yet: ${describe(error)}`);
    }
  }

  /** Stops an archived price being sold in Stripe. Never fails the caller. */
  async archiveInStripe(stripePriceId: string | null): Promise<void> {
    if (!stripePriceId || !this.stripe.isConfigured()) return;
    try {
      await this.stripe.archivePrice(stripePriceId);
    } catch (error: unknown) {
      this.logger.warn(`Stripe price ${stripePriceId} not archived: ${describe(error)}`);
    }
  }

  private async ensureProduct(plan: PlanRow): Promise<string> {
    if (plan.stripeProductId) return plan.stripeProductId;
    const settings = await this.settings.row();
    const productId = await this.stripe.createProduct({
      name: `StudiPod ${plan.name}`,
      description: plan.description,
      statementDescriptor: settings.statementDescriptor,
      planId: plan.id,
    });
    await this.prisma.billingPlan.update({
      where: { id: plan.id },
      data: { stripeProductId: productId },
    });
    return productId;
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
