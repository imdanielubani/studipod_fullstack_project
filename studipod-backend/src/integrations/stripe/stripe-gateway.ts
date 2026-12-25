import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import Stripe from 'stripe';
import { paymentConfig } from '../../config/payment.config';

/** A Stripe object as JSON (subscriptions, refunds): read by the billing parsers. */
export type StripeObject = Readonly<Record<string, unknown>>;

export type StripeInterval = 'month' | 'year';

export interface CheckoutRequest {
  readonly customerId: string;
  readonly priceId: string;
  readonly userId: string;
  readonly planId: string;
  readonly successUrl: string;
  readonly cancelUrl: string;
  /** 0 for none. */
  readonly trialDays: number;
}

export interface CheckoutSessionView {
  readonly id: string;
  readonly url: string | null;
  /** "open", "complete" or "expired". */
  readonly status: string | null;
  readonly customerId: string | null;
  readonly subscriptionId: string | null;
  /** The candidate it was started for (client_reference_id). */
  readonly userId: string | null;
}

export interface RefundRequest {
  readonly paymentIntentId: string;
  readonly amountCents: number;
  /** Sent as Stripe's Idempotency-Key, so a retried request refunds once. */
  readonly idempotencyKey: string;
  readonly userId: string | null;
}

/**
 * Everything billing asks of Stripe. Card details never reach StudiPod: candidates pay on
 * Stripe Checkout and manage cards in the Customer Portal. Replaced by a fake in tests.
 */
export abstract class StripeGateway {
  /** True when STRIPE_SECRET_KEY is set. */
  abstract isConfigured(): boolean;
  /** "test" or "live" from the key's prefix (never the key), or null without one. */
  abstract mode(): 'test' | 'live' | null;
  abstract createCustomer(input: {
    readonly email: string;
    readonly name: string;
    readonly userId: string;
  }): Promise<string>;
  abstract createProduct(input: {
    readonly name: string;
    readonly description: string;
    readonly statementDescriptor: string;
    readonly planId: string;
  }): Promise<string>;
  abstract updateProduct(
    productId: string,
    input: { readonly name: string; readonly description: string },
  ): Promise<void>;
  abstract createPrice(input: {
    readonly productId: string;
    readonly amountCents: number;
    readonly interval: StripeInterval;
    readonly planId: string;
  }): Promise<string>;
  abstract archivePrice(priceId: string): Promise<void>;
  abstract createCheckoutSession(request: CheckoutRequest): Promise<CheckoutSessionView>;
  abstract retrieveCheckoutSession(sessionId: string): Promise<CheckoutSessionView>;
  abstract retrieveSubscription(subscriptionId: string): Promise<StripeObject>;
  abstract createPortalSession(customerId: string, returnUrl: string): Promise<string>;
  /** Cancel at the end of the paid period (true) or keep renewing (false). */
  abstract setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<StripeObject>;
  abstract createRefund(request: RefundRequest): Promise<StripeObject>;
  /** The payment behind an invoice, when the invoice event didn't carry it. */
  abstract paymentIntentForInvoice(invoiceId: string): Promise<string | null>;
}

const asObject = (value: unknown): StripeObject => value as StripeObject;
const idOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }
  return null;
};

/** The real Stripe API, with the secret key from STRIPE_SECRET_KEY. */
@Injectable()
export class StripeClientGateway extends StripeGateway {
  private client: Stripe | null = null;

  constructor(
    @Inject(paymentConfig.KEY) private readonly settings: ConfigType<typeof paymentConfig>,
  ) {
    super();
  }

  isConfigured(): boolean {
    return this.settings.stripeSecretKey.length > 0;
  }

  mode(): 'test' | 'live' | null {
    return stripeModeOf(this.settings.stripeSecretKey);
  }

  async createCustomer(input: { email: string; name: string; userId: string }): Promise<string> {
    const customer = await this.stripe().customers.create(
      { email: input.email, name: input.name, metadata: { userId: input.userId } },
      { idempotencyKey: `customer-${input.userId}` },
    );
    return customer.id;
  }

  async createProduct(input: {
    name: string;
    description: string;
    statementDescriptor: string;
    planId: string;
  }): Promise<string> {
    const product = await this.stripe().products.create({
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      ...(input.statementDescriptor ? { statement_descriptor: input.statementDescriptor } : {}),
      metadata: { planId: input.planId },
    });
    return product.id;
  }

  async updateProduct(productId: string, input: { name: string; description: string }) {
    await this.stripe().products.update(productId, {
      name: input.name,
      description: input.description || '',
    });
  }

  async createPrice(input: {
    productId: string;
    amountCents: number;
    interval: StripeInterval;
    planId: string;
  }): Promise<string> {
    const price = await this.stripe().prices.create({
      product: input.productId,
      currency: 'usd',
      unit_amount: input.amountCents,
      recurring: { interval: input.interval },
      metadata: { planId: input.planId },
    });
    return price.id;
  }

  async archivePrice(priceId: string): Promise<void> {
    await this.stripe().prices.update(priceId, { active: false });
  }

  async createCheckoutSession(request: CheckoutRequest): Promise<CheckoutSessionView> {
    const session = await this.stripe().checkout.sessions.create({
      mode: 'subscription',
      customer: request.customerId,
      client_reference_id: request.userId,
      line_items: [{ price: request.priceId, quantity: 1 }],
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
      metadata: { userId: request.userId, planId: request.planId },
      subscription_data: {
        metadata: { userId: request.userId, planId: request.planId },
        ...(request.trialDays > 0 ? { trial_period_days: request.trialDays } : {}),
      },
    });
    return checkoutView(asObject(session));
  }

  async retrieveCheckoutSession(sessionId: string): Promise<CheckoutSessionView> {
    return checkoutView(asObject(await this.stripe().checkout.sessions.retrieve(sessionId)));
  }

  async retrieveSubscription(subscriptionId: string): Promise<StripeObject> {
    return asObject(await this.stripe().subscriptions.retrieve(subscriptionId));
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<string> {
    const session = await this.stripe().billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return session.url;
  }

  async setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<StripeObject> {
    return asObject(
      await this.stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: cancel }),
    );
  }

  async createRefund(request: RefundRequest): Promise<StripeObject> {
    const refund = await this.stripe().refunds.create(
      {
        payment_intent: request.paymentIntentId,
        amount: request.amountCents,
        reason: 'requested_by_customer',
        metadata: request.userId ? { userId: request.userId } : {},
      },
      { idempotencyKey: request.idempotencyKey },
    );
    return asObject(refund);
  }

  async paymentIntentForInvoice(invoiceId: string): Promise<string | null> {
    const payments = await this.stripe().invoicePayments.list({ invoice: invoiceId, limit: 5 });
    for (const row of payments.data) {
      const payment = (row as unknown as { payment?: { payment_intent?: unknown } }).payment;
      const id = idOf(payment?.payment_intent);
      if (id) return id;
    }
    return null;
  }

  private stripe(): Stripe {
    if (!this.client) {
      if (!this.isConfigured()) throw new Error('Stripe is not configured');
      this.client = new Stripe(this.settings.stripeSecretKey, {
        appInfo: { name: 'StudiPod' },
        maxNetworkRetries: 2,
      });
    }
    return this.client;
  }
}

export function stripeModeOf(secretKey: string): 'test' | 'live' | null {
  if (!secretKey) return null;
  if (/^(sk|rk)_live_/.test(secretKey)) return 'live';
  return 'test';
}

export function checkoutView(session: StripeObject): CheckoutSessionView {
  return {
    id: String(session.id),
    url: typeof session.url === 'string' ? session.url : null,
    status: typeof session.status === 'string' ? session.status : null,
    customerId: idOf(session.customer),
    subscriptionId: idOf(session.subscription),
    userId: typeof session.client_reference_id === 'string' ? session.client_reference_id : null,
  };
}

/**
 * Checks a webhook's `Stripe-Signature` against the raw body and the endpoint secret, and
 * returns the event. Throws when it doesn't match or is older than five minutes.
 */
export function verifyStripeEvent(
  rawBody: Buffer,
  signature: string,
  secret: string,
): StripeObject {
  return asObject(Stripe.webhooks.constructEvent(rawBody, signature, secret));
}

/** For tests: a valid `Stripe-Signature` header for a body. */
export function stripeTestSignature(payload: string, secret: string): string {
  return Stripe.webhooks.generateTestHeaderString({ payload, secret });
}
