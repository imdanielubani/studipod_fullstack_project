import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ApiException } from '../../common/exceptions/api.exception';
import { paymentConfig } from '../../config/payment.config';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import { StripeGateway, verifyStripeEvent } from '../../integrations/stripe/stripe-gateway';
import { BILLING_ERROR_CODES as CODES } from '../subscriptions/billing.constants';
import { BillingSync } from './billing-sync.service';
import {
  chargeFacts,
  checkoutFacts,
  eventFacts,
  invoiceFacts,
  invoicePaymentFacts,
  refundFacts,
  subscriptionFacts,
  type StripeEventFacts,
} from './stripe-event-parsers';

export interface WebhookResult {
  readonly received: true;
  /** Already processed earlier (Stripe sent it again): nothing was applied. */
  readonly duplicate: boolean;
}

const SUBSCRIPTION_EVENTS = new Set([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'customer.subscription.trial_will_end',
]);
const INVOICE_EVENTS = new Set([
  'invoice.created',
  'invoice.finalized',
  'invoice.updated',
  'invoice.paid',
  'invoice.payment_succeeded',
  'invoice.payment_failed',
  'invoice.voided',
  'invoice.marked_uncollectible',
]);
const REFUND_EVENTS = new Set(['refund.created', 'refund.updated', 'charge.refund.updated']);
const CHARGE_EVENTS = new Set(['charge.succeeded', 'charge.refunded', 'charge.updated']);

/** The event types to select in Stripe › Developers › Webhooks. */
export const STRIPE_EVENT_TYPES = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.finalized',
  'invoice.voided',
  'invoice_payment.paid',
  'charge.succeeded',
  'charge.refunded',
  'refund.created',
  'refund.updated',
] as const;

/**
 * Stripe webhooks: checks the signature with STRIPE_WEBHOOK_SECRET against the raw body,
 * records each event by its id (one already processed is acknowledged and skipped), then
 * applies it. A failure is recorded and answered with an error so Stripe sends it again.
 */
@Injectable()
export class StripeWebhooks {
  private readonly logger = new Logger(StripeWebhooks.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: BillingSync,
    private readonly stripe: StripeGateway,
    @Inject(paymentConfig.KEY) private readonly settings: ConfigType<typeof paymentConfig>,
  ) {}

  async receive(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<WebhookResult> {
    if (!this.settings.stripeWebhookSecret) {
      throw new ApiException({
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: CODES.webhookUnconfigured,
        message: 'Stripe webhooks aren’t set up on this server.',
      });
    }
    let facts: StripeEventFacts | null = null;
    try {
      if (!rawBody || !signature) throw new Error('missing body or signature');
      facts = eventFacts(verifyStripeEvent(rawBody, signature, this.settings.stripeWebhookSecret));
    } catch (error: unknown) {
      this.logger.warn(`Stripe webhook refused: ${error instanceof Error ? error.message : error}`);
    }
    if (!facts) {
      throw new ApiException({
        status: HttpStatus.BAD_REQUEST,
        code: CODES.webhookSignature,
        message: 'The Stripe signature doesn’t match.',
      });
    }
    return this.process(facts);
  }

  async process(facts: StripeEventFacts): Promise<WebhookResult> {
    const seen = await this.prisma.billingWebhookEvent.findUnique({ where: { id: facts.id } });
    if (seen?.processedAt) return { received: true, duplicate: true };
    if (!seen) {
      try {
        await this.prisma.billingWebhookEvent.create({
          data: { id: facts.id, type: facts.type, createdAt: facts.createdAt },
        });
      } catch (error: unknown) {
        // The same event arriving twice at once: the other request applies it.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return { received: true, duplicate: true };
        }
        throw error;
      }
    }
    try {
      await this.apply(facts);
      await this.prisma.billingWebhookEvent.update({
        where: { id: facts.id },
        data: { processedAt: new Date(), error: null },
      });
      return { received: true, duplicate: false };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Stripe event ${facts.id} (${facts.type}) failed: ${message}`);
      await this.prisma.billingWebhookEvent.update({
        where: { id: facts.id },
        data: { error: message.slice(0, 500) },
      });
      throw error;
    }
  }

  private async apply(event: StripeEventFacts): Promise<void> {
    const { type, object, createdAt } = event;
    if (type === 'checkout.session.completed') {
      const checkout = checkoutFacts(object);
      if (!checkout) return;
      if (checkout.userId && checkout.customerId) {
        await this.sync.linkCustomer(checkout.userId, checkout.customerId);
      }
      if (checkout.subscriptionId && this.stripe.isConfigured()) {
        const subscription = subscriptionFacts(
          await this.stripe.retrieveSubscription(checkout.subscriptionId),
        );
        if (subscription) await this.sync.applySubscription(subscription, createdAt);
      }
      return;
    }
    if (SUBSCRIPTION_EVENTS.has(type)) {
      const subscription = subscriptionFacts(object);
      if (subscription) await this.sync.applySubscription(subscription, createdAt);
      return;
    }
    if (INVOICE_EVENTS.has(type)) {
      const invoice = invoiceFacts(object);
      if (invoice) await this.sync.applyInvoice(invoice, type);
      return;
    }
    if (type === 'invoice_payment.paid') {
      const link = invoicePaymentFacts(object);
      if (link) await this.sync.linkPaymentIntent(link.invoiceId, link.paymentIntentId);
      return;
    }
    if (CHARGE_EVENTS.has(type)) {
      await this.sync.applyCharge(chargeFacts(object));
      return;
    }
    if (REFUND_EVENTS.has(type)) {
      const refund = refundFacts(object);
      if (refund) await this.sync.applyRefund(refund);
    }
    // Other event types are recorded and acknowledged.
  }
}
