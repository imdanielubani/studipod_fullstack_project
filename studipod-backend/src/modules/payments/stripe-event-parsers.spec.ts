import { paymentStatusAfterRefunds, timelineKinds } from './billing-sync.service';
import {
  chargeFacts,
  checkoutFacts,
  eventFacts,
  invoiceFacts,
  refundFacts,
  subscriptionFacts,
} from './stripe-event-parsers';

const T = 1_798_000_000;

describe('Stripe event parsers', () => {
  it('reads an event, and refuses one without its parts', () => {
    expect(
      eventFacts({
        id: 'evt_1',
        type: 'invoice.paid',
        created: T,
        data: { object: { id: 'in_1' } },
      }),
    ).toMatchObject({ id: 'evt_1', type: 'invoice.paid', createdAt: new Date(T * 1000) });
    expect(eventFacts({ id: 'evt_1', type: 'invoice.paid', created: T })).toBeNull();
  });

  it('reads a subscription in the newer layout (periods on the item)', () => {
    const facts = subscriptionFacts({
      id: 'sub_1',
      status: 'active',
      customer: 'cus_1',
      cancel_at_period_end: false,
      start_date: T,
      metadata: { userId: 'user-1', planId: 'plan-1' },
      items: {
        data: [
          {
            quantity: 1,
            current_period_start: T,
            current_period_end: T + 2_592_000,
            price: {
              id: 'price_1',
              unit_amount: 9588,
              currency: 'usd',
              recurring: { interval: 'year' },
            },
          },
        ],
      },
    });
    expect(facts).toMatchObject({
      stripeSubscriptionId: 'sub_1',
      status: 'ACTIVE',
      customerId: 'cus_1',
      stripePriceId: 'price_1',
      amountCents: 9588,
      interval: 'YEAR',
      currentPeriodEnd: new Date((T + 2_592_000) * 1000),
      userId: 'user-1',
      planId: 'plan-1',
    });
  });

  it('treats a cancel date from the portal as cancelling at period end', () => {
    const facts = subscriptionFacts({
      id: 'sub_1',
      status: 'active',
      cancel_at: T,
      items: { data: [] },
    });
    expect(facts?.cancelAtPeriodEnd).toBe(true);
    expect(subscriptionFacts({ id: 'sub_1', status: 'nonsense' })).toBeNull();
  });

  it('finds the subscription of an invoice in either layout', () => {
    const newer = invoiceFacts({
      id: 'in_1',
      status: 'paid',
      created: T,
      amount_due: 999,
      amount_paid: 999,
      parent: { subscription_details: { subscription: 'sub_1' } },
      payments: { data: [{ payment: { payment_intent: 'pi_1' } }] },
      status_transitions: { paid_at: T },
    });
    expect(newer).toMatchObject({
      stripeSubscriptionId: 'sub_1',
      status: 'PAID',
      paymentIntentId: 'pi_1',
      paidAt: new Date(T * 1000),
    });
    const older = invoiceFacts({
      id: 'in_2',
      status: 'open',
      subscription: 'sub_2',
      payment_intent: 'pi_2',
    });
    expect(older).toMatchObject({ stripeSubscriptionId: 'sub_2', paymentIntentId: 'pi_2' });
  });

  it('reads the card and refunds of a charge, never more of the card', () => {
    const charge = chargeFacts({
      payment_intent: 'pi_1',
      amount_refunded: 500,
      payment_method_details: { card: { brand: 'visa', last4: '4242', exp_year: 2030 } },
      refunds: { data: [{ id: 're_1', status: 'succeeded', amount: 500, payment_intent: 'pi_1' }] },
    });
    expect(charge).toEqual({
      paymentIntentId: 'pi_1',
      invoiceId: null,
      amountRefundedCents: 500,
      cardBrand: 'visa',
      cardLast4: '4242',
      failureMessage: null,
      refunds: [
        { stripeRefundId: 're_1', paymentIntentId: 'pi_1', amountCents: 500, status: 'SUCCEEDED' },
      ],
    });
    expect(refundFacts({ id: 're_2', status: 'requires_action', amount: 1 })?.status).toBe(
      'PENDING',
    );
  });

  it('reads only subscription checkouts', () => {
    expect(
      checkoutFacts({
        mode: 'subscription',
        client_reference_id: 'u1',
        customer: 'cus_1',
        subscription: 'sub_1',
      }),
    ).toEqual({ userId: 'u1', customerId: 'cus_1', subscriptionId: 'sub_1' });
    expect(checkoutFacts({ mode: 'payment' })).toBeNull();
  });
});

describe('billing sync rules', () => {
  it('works out the payment status from what was refunded', () => {
    expect(paymentStatusAfterRefunds(999, 0, 'SUCCEEDED')).toBe('SUCCEEDED');
    expect(paymentStatusAfterRefunds(999, 500, 'SUCCEEDED')).toBe('PARTIALLY_REFUNDED');
    expect(paymentStatusAfterRefunds(999, 999, 'PARTIALLY_REFUNDED')).toBe('REFUNDED');
    expect(paymentStatusAfterRefunds(999, 999, 'FAILED')).toBe('FAILED');
  });

  it('writes the timeline of a change', () => {
    const base = { status: 'ACTIVE' as const, cancelAtPeriodEnd: false, planId: 'p' };
    expect(timelineKinds(null, base)).toEqual(['started']);
    expect(timelineKinds(base, { ...base, cancelAtPeriodEnd: true })).toEqual(['cancel_scheduled']);
    expect(timelineKinds({ ...base, cancelAtPeriodEnd: true }, base)).toEqual(['resumed']);
    expect(timelineKinds({ ...base, status: 'PAST_DUE' }, base)).toEqual(['recovered']);
    expect(timelineKinds(base, { ...base, status: 'CANCELED' })).toEqual(['ended']);
    expect(timelineKinds(base, { ...base, planId: 'q' })).toEqual(['plan_changed']);
  });
});
