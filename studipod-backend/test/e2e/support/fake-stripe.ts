import {
  StripeGateway,
  type CheckoutRequest,
  type CheckoutSessionView,
  type RefundRequest,
  type StripeObject,
} from '../../../src/integrations/stripe/stripe-gateway';

/** Stripe for the e2e specs: remembers what was asked and answers like Stripe would. */
export class FakeStripeGateway extends StripeGateway {
  configured = true;
  private next = 1;
  readonly customers: { id: string; email: string; userId: string }[] = [];
  readonly prices: { id: string; amountCents: number; interval: string; archived: boolean }[] = [];
  readonly checkouts: (CheckoutRequest & { id: string; subscriptionId: string | null })[] = [];
  readonly subscriptions = new Map<string, Record<string, unknown>>();
  readonly refunds: (RefundRequest & { id: string })[] = [];

  reset(): void {
    this.configured = true;
    this.customers.length = 0;
    this.prices.length = 0;
    this.checkouts.length = 0;
    this.subscriptions.clear();
    this.refunds.length = 0;
  }

  private id(prefix: string): string {
    return `${prefix}_test_${this.next++}`;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  mode(): 'test' | 'live' | null {
    return this.configured ? 'test' : null;
  }

  createCustomer(input: { email: string; name: string; userId: string }): Promise<string> {
    const id = this.id('cus');
    this.customers.push({ id, email: input.email, userId: input.userId });
    return Promise.resolve(id);
  }

  createProduct(): Promise<string> {
    return Promise.resolve(this.id('prod'));
  }

  updateProduct(): Promise<void> {
    return Promise.resolve();
  }

  createPrice(input: { amountCents: number; interval: string }): Promise<string> {
    const id = this.id('price');
    this.prices.push({
      id,
      amountCents: input.amountCents,
      interval: input.interval,
      archived: false,
    });
    return Promise.resolve(id);
  }

  archivePrice(priceId: string): Promise<void> {
    const price = this.prices.find((row) => row.id === priceId);
    if (price) price.archived = true;
    return Promise.resolve();
  }

  createCheckoutSession(request: CheckoutRequest): Promise<CheckoutSessionView> {
    const id = this.id('cs');
    this.checkouts.push({ ...request, id, subscriptionId: null });
    return Promise.resolve({
      id,
      url: `https://checkout.stripe.test/${id}`,
      status: 'open',
      customerId: request.customerId,
      subscriptionId: null,
      userId: request.userId,
    });
  }

  /** What Stripe does when the person pays on the Checkout page. */
  completeCheckout(
    sessionId: string,
    now = Math.floor(Date.now() / 1000),
  ): Record<string, unknown> {
    const checkout = this.checkouts.find((row) => row.id === sessionId);
    if (!checkout) throw new Error(`No checkout ${sessionId}`);
    const price = this.prices.find((row) => row.id === checkout.priceId);
    const subscriptionId = this.id('sub');
    checkout.subscriptionId = subscriptionId;
    const subscription = {
      id: subscriptionId,
      object: 'subscription',
      status: 'active',
      customer: checkout.customerId,
      cancel_at_period_end: false,
      start_date: now,
      metadata: { userId: checkout.userId, planId: checkout.planId },
      items: {
        data: [
          {
            quantity: 1,
            current_period_start: now,
            current_period_end: now + 30 * 24 * 60 * 60,
            price: {
              id: checkout.priceId,
              unit_amount: price?.amountCents ?? 0,
              currency: 'usd',
              recurring: { interval: price?.interval ?? 'month' },
            },
          },
        ],
      },
    };
    this.subscriptions.set(subscriptionId, subscription);
    return subscription;
  }

  retrieveCheckoutSession(sessionId: string): Promise<CheckoutSessionView> {
    const checkout = this.checkouts.find((row) => row.id === sessionId);
    if (!checkout) return Promise.reject(new Error('No such checkout session'));
    return Promise.resolve({
      id: checkout.id,
      url: null,
      status: checkout.subscriptionId ? 'complete' : 'open',
      customerId: checkout.customerId,
      subscriptionId: checkout.subscriptionId,
      userId: checkout.userId,
    });
  }

  retrieveSubscription(subscriptionId: string): Promise<StripeObject> {
    const subscription = this.subscriptions.get(subscriptionId);
    return subscription
      ? Promise.resolve(subscription)
      : Promise.reject(new Error('No such subscription'));
  }

  createPortalSession(customerId: string): Promise<string> {
    return Promise.resolve(`https://billing.stripe.test/p/${customerId}`);
  }

  setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<StripeObject> {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) return Promise.reject(new Error('No such subscription'));
    subscription.cancel_at_period_end = cancel;
    return Promise.resolve(subscription);
  }

  createRefund(request: RefundRequest): Promise<StripeObject> {
    const done = this.refunds.find((row) => row.idempotencyKey === request.idempotencyKey);
    const id = done?.id ?? this.id('re');
    if (!done) this.refunds.push({ ...request, id });
    return Promise.resolve({
      id,
      status: 'succeeded',
      amount: request.amountCents,
      payment_intent: request.paymentIntentId,
    });
  }

  paymentIntentForInvoice(): Promise<string | null> {
    return Promise.resolve(null);
  }
}
