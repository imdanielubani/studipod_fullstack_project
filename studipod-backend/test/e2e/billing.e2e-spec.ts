import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { StripeGateway, stripeTestSignature } from '../../src/integrations/stripe/stripe-gateway';
import { paymentConfig } from '../../src/config/payment.config';
import { MatchingSettingsService } from '../../src/modules/matching/matching-settings.service';
import { actionCode, adminWith, roleWith } from './support/admin-team-helpers';
import { FakeStripeGateway } from './support/fake-stripe';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const WEBHOOK_SECRET = 'whsec_e2e_only';
const SUPER = 'ada@studipod.com';

jest.setTimeout(120_000);

let t: TestApp;
let stripe: FakeStripeGateway;
let sessions: CandidateSessionService;
const payments = { stripeSecretKey: 'sk_test_e2e', stripeWebhookSecret: WEBHOOK_SECRET };

interface Person {
  id: string;
  token: string;
}

interface Plan {
  id: string;
  key: string;
  name: string;
  isDefault: boolean;
  forSale: boolean;
  comingSoonLabel: string | null;
  prices: { month: { amountCents: number } | null; year: { amountCents: number } | null };
  yearlySavingPercent: number | null;
  limits: { partnerRequestsPerWeek: number | null; studyGroupsMax: number };
  features: string[];
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT';

const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;

function call(
  origin: string,
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const me = (method: Method, path: string, person?: Person, body?: object) =>
  call(WEBAPP_ORIGIN, method, path, person?.token, body);
const console_ = (method: Method, path: string, token: string, body?: object) =>
  call(DASHBOARD_ORIGIN, method, path, token, body);

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

let eventNumber = 0;
/** Sends a signed Stripe event to the webhook, like Stripe. */
function webhook(type: string, object: object, created = Math.floor(Date.now() / 1000)) {
  eventNumber += 1;
  const payload = JSON.stringify({ id: `evt_e2e_${eventNumber}`, type, created, data: { object } });
  return sendRaw(payload, stripeTestSignature(payload, WEBHOOK_SECRET));
}

function sendRaw(payload: string, signature: string) {
  return t.app.inject({
    method: 'POST',
    url: `${API}/payments/stripe/webhook`,
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
    payload,
  });
}

/** Subscribes `person` to Plus monthly through Checkout, the success page and the webhook. */
async function subscribe(person: Person): Promise<{ subscriptionId: string; customerId: string }> {
  const started = await me('POST', '/billing/checkout', person, {
    planKey: 'plus',
    interval: 'month',
  });
  expect(started.statusCode).toBe(201);
  const checkout = stripe.checkouts.at(-1);
  if (!checkout) throw new Error('No checkout');
  const subscription = stripe.completeCheckout(checkout.id);
  const synced = await me('POST', `/billing/checkout/sessions/${checkout.id}/sync`, person);
  expect(synced.statusCode).toBe(200);
  return { subscriptionId: String(subscription.id), customerId: checkout.customerId };
}

function paidInvoice(subscriptionId: string, customerId: string, id = 'in_e2e_1') {
  const now = Math.floor(Date.now() / 1000);
  return {
    id,
    object: 'invoice',
    status: 'paid',
    number: 'STUDIPOD-0001',
    customer: customerId,
    created: now,
    amount_due: 999,
    amount_paid: 999,
    currency: 'usd',
    billing_reason: 'subscription_create',
    hosted_invoice_url: 'https://invoice.stripe.test/i/1',
    invoice_pdf: 'https://invoice.stripe.test/i/1.pdf',
    parent: { subscription_details: { subscription: subscriptionId } },
    payments: { data: [{ payment: { payment_intent: `pi_${id}` } }] },
    status_transitions: { paid_at: now },
  };
}

beforeAll(async () => {
  stripe = new FakeStripeGateway();
  t = await createTestApp([
    { provide: StripeGateway, useValue: stripe },
    { provide: paymentConfig.KEY, useValue: payments },
  ]);
  sessions = t.app.get(CandidateSessionService);
});

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
  stripe.reset();
  payments.stripeSecretKey = 'sk_test_e2e';
  payments.stripeWebhookSecret = WEBHOOK_SECRET;
});

describe('Plans (public)', () => {
  it('lists the starter plans in US dollars without signing in', async () => {
    const response = await me('GET', '/billing/plans');
    expect(response.statusCode).toBe(200);
    const body = data<{ plans: Plan[]; settings: { currency: string; paymentsEnabled: boolean } }>(
      response,
    );
    expect(body.settings).toMatchObject({ currency: 'usd', paymentsEnabled: true });
    expect(body.plans.map((plan) => plan.key)).toEqual(['free', 'plus', 'premium']);
    const [free, plus, premium] = body.plans;
    expect(free).toMatchObject({ isDefault: true, forSale: false, limits: { studyGroupsMax: 0 } });
    expect(free?.limits.partnerRequestsPerWeek).toBe(5);
    expect(plus).toMatchObject({
      forSale: true,
      prices: { month: { amountCents: 999 }, year: { amountCents: 9588 } },
      yearlySavingPercent: 20,
      limits: { partnerRequestsPerWeek: null, studyGroupsMax: 10 },
    });
    expect(premium).toMatchObject({ forSale: false, comingSoonLabel: 'Coming in 2027' });
  });

  it('says payments aren’t set up when Stripe isn’t connected, and never shows keys', async () => {
    stripe.configured = false;
    const amara = await candidate('Amara', 'Nwosu');
    const plans = data<{ settings: { paymentsEnabled: boolean } }>(
      await me('GET', '/billing/plans'),
    );
    expect(plans.settings.paymentsEnabled).toBe(false);
    const started = await me('POST', '/billing/checkout', amara, {
      planKey: 'plus',
      interval: 'month',
    });
    expect(started.statusCode).toBe(503);
    expect(errorOf(started).code).toBe('billing.not_configured');

    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const settings = await console_('GET', '/admin/billing/settings', admin.token);
    expect(data<{ stripe: { connected: boolean } }>(settings).stripe.connected).toBe(false);
    expect(settings.body).not.toContain('sk_test_e2e');
    expect(settings.body).not.toContain(WEBHOOK_SECRET);
  });
});

describe('Subscribing', () => {
  it('upgrades through Checkout, unlocks study groups and unlimited requests', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const before = data<{ plan: { key: string }; usage: { studyGroups: { limit: number } } }>(
      await me('GET', '/billing/me', amara),
    );
    expect(before.plan.key).toBe('free');
    expect(before.usage.studyGroups.limit).toBe(0);

    const started = await me('POST', '/billing/checkout', amara, {
      planKey: 'plus',
      interval: 'month',
    });
    expect(data<{ url: string }>(started).url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const checkout = stripe.checkouts[0];
    expect(checkout).toMatchObject({ userId: amara.id, trialDays: 0 });
    expect(checkout?.successUrl).toContain('/settings/plan-and-billing/checkout/success');
    expect(stripe.prices.map((price) => price.amountCents)).toEqual([999]);

    stripe.completeCheckout(checkout?.id ?? '');
    const synced = data<{ plan: { key: string }; source: string; checkoutStatus: string }>(
      await me('POST', `/billing/checkout/sessions/${checkout?.id}/sync`, amara),
    );
    expect(synced).toMatchObject({
      plan: { key: 'plus' },
      source: 'subscription',
      checkoutStatus: 'complete',
    });

    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: amara.id } });
    expect(user.plan).toBe('PLUS');
    const overview = data<{ allowance: { limit: number | null } }>(
      await me('GET', '/partners/overview', amara),
    );
    expect(overview.allowance.limit).toBeNull();

    const again = await me('POST', '/billing/checkout', amara, {
      planKey: 'plus',
      interval: 'year',
    });
    expect(errorOf(again).code).toBe('billing.already_subscribed');
    const portal = await me('POST', '/billing/portal', amara);
    expect(data<{ url: string }>(portal).url).toContain('billing.stripe.test');
  });

  it('can’t buy Free or a plan that is coming soon, and can join its waitlist', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    for (const planKey of ['free', 'premium']) {
      const started = await me('POST', '/billing/checkout', amara, { planKey, interval: 'month' });
      expect(errorOf(started).code).toBe('billing.plan_not_for_sale');
    }
    expect((await me('POST', '/billing/plans/premium/waitlist', amara)).statusCode).toBe(200);
    expect((await me('POST', '/billing/plans/premium/waitlist', amara)).statusCode).toBe(200);
    expect(
      data<{ waitlistPlanKeys: string[] }>(await me('GET', '/billing/me', amara)).waitlistPlanKeys,
    ).toEqual(['premium']);
  });

  it('can’t sync someone else’s checkout', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bakare');
    await me('POST', '/billing/checkout', amara, { planKey: 'plus', interval: 'month' });
    const checkout = stripe.checkouts[0];
    stripe.completeCheckout(checkout?.id ?? '');
    const stolen = await me('POST', `/billing/checkout/sessions/${checkout?.id}/sync`, tunde);
    expect(stolen.statusCode).toBe(404);
  });
});

describe('Stripe webhooks', () => {
  it('refuses events without a valid signature', async () => {
    const payload = JSON.stringify({
      id: 'evt_bad',
      type: 'invoice.paid',
      created: 1,
      data: { object: {} },
    });
    expect((await sendRaw(payload, 't=1,v1=forged')).statusCode).toBe(400);
    const tampered = await sendRaw(
      payload.replace('invoice.paid', 'charge.refunded'),
      stripeTestSignature(payload, WEBHOOK_SECRET),
    );
    expect(tampered.statusCode).toBe(400);
    payments.stripeWebhookSecret = '';
    expect((await sendRaw(payload, 't=1,v1=x')).statusCode).toBe(503);
  });

  it('records invoices and payments once, and sends the receipt once', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const { subscriptionId, customerId } = await subscribe(amara);
    const payload = JSON.stringify({
      id: 'evt_receipt',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: { object: paidInvoice(subscriptionId, customerId) },
    });
    const signature = stripeTestSignature(payload, WEBHOOK_SECRET);
    const first = await sendRaw(payload, signature);
    expect(first.statusCode).toBe(200);
    expect(data<{ duplicate: boolean }>(first).duplicate).toBe(false);
    const repeat = await sendRaw(payload, signature);
    expect(data<{ duplicate: boolean }>(repeat).duplicate).toBe(true);

    expect(await t.prisma.billingPayment.count()).toBe(1);
    expect(
      await t.prisma.notification.count({ where: { userId: amara.id, type: 'billing.receipt' } }),
    ).toBe(1);

    const invoices = data<{
      items: { number: string; amountPaidCents: number; planName: string }[];
    }>(await me('GET', '/billing/invoices', amara));
    expect(invoices.items).toEqual([
      expect.objectContaining({ number: 'STUDIPOD-0001', amountPaidCents: 999 }),
    ]);
  });

  it('ignores an older subscription event that arrives after a newer one', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const { subscriptionId } = await subscribe(amara);
    const live = stripe.subscriptions.get(subscriptionId) ?? {};
    const later = Math.floor(Date.now() / 1000) + 60;
    await webhook('customer.subscription.updated', { ...live, cancel_at_period_end: true }, later);
    await webhook(
      'customer.subscription.updated',
      { ...live, cancel_at_period_end: false },
      later - 30,
    );
    const row = await t.prisma.billingSubscription.findFirstOrThrow({
      where: { userId: amara.id },
    });
    expect(row.cancelAtPeriodEnd).toBe(true);
  });

  it('moves them to Free when the subscription ends, and tells them', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const { subscriptionId } = await subscribe(amara);
    const live = stripe.subscriptions.get(subscriptionId) ?? {};
    const now = Math.floor(Date.now() / 1000) + 5;
    await webhook(
      'customer.subscription.deleted',
      { ...live, status: 'canceled', ended_at: now },
      now,
    );
    const after = data<{ plan: { key: string } }>(await me('GET', '/billing/me', amara));
    expect(after.plan.key).toBe('free');
    expect(
      await t.prisma.notification.count({
        where: { userId: amara.id, type: 'billing.subscription-ended' },
      }),
    ).toBe(1);
  });

  it('tells the candidate and billing administrators about a failed payment', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const { subscriptionId, customerId } = await subscribe(amara);
    const failed = {
      ...paidInvoice(subscriptionId, customerId, 'in_e2e_failed'),
      status: 'open',
      amount_paid: 0,
      billing_reason: 'subscription_cycle',
      status_transitions: {},
    };
    expect((await webhook('invoice.payment_failed', failed)).statusCode).toBe(200);
    const payment = await t.prisma.billingPayment.findFirstOrThrow({ where: { userId: amara.id } });
    expect(payment.status).toBe('FAILED');
    expect(
      await t.prisma.notification.count({
        where: { userId: amara.id, type: 'billing.payment-failed' },
      }),
    ).toBe(1);
    const bell = data<{ items: { type: string; link: string }[] }>(
      await console_('GET', '/admin/notifications', admin.token),
    );
    expect(bell.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'billing.payment_failed',
          link: `/billing/transactions/${payment.id}`,
        }),
      ]),
    );
  });
});

describe('Admin billing', () => {
  it('needs billing.view to read and billing.manage to change', async () => {
    await roleWith(t, 'viewer', ['billing.view']);
    const viewer = await adminWith(t, 'bola@studipod.com', 'Bola', 'Ade', ['viewer']);
    await roleWith(t, 'nobody', ['users.view']);
    const nobody = await adminWith(t, 'kemi@studipod.com', 'Kemi', 'Obi', ['nobody']);
    expect((await console_('GET', '/admin/billing/overview', nobody.token)).statusCode).toBe(403);
    expect((await console_('GET', '/admin/billing/overview', viewer.token)).statusCode).toBe(200);
    const settings = await console_('PATCH', '/admin/billing/settings', viewer.token, {
      gracePeriodDays: 3,
    });
    expect(settings.statusCode).toBe(403);
    const plans = data<{ items: { id: string }[] }>(
      await console_('GET', '/admin/billing/plans', viewer.token),
    );
    const edit = await console_(
      'PATCH',
      `/admin/billing/plans/${plans.items[1]?.id}`,
      viewer.token,
      {
        name: 'Plus+',
      },
    );
    expect(edit.statusCode).toBe(403);
  });

  it('changes a price: the old one is archived, subscribers keep theirs', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    await subscribe(amara);
    const plans = data<{ items: { id: string; key: string }[] }>(
      await console_('GET', '/admin/billing/plans', admin.token),
    );
    const plus = plans.items.find((plan) => plan.key === 'plus');
    const changed = await console_('PATCH', `/admin/billing/plans/${plus?.id}`, admin.token, {
      monthlyPriceCents: 1299,
      features: ['Everything in Free', 'Unlimited partner requests'],
      reason: 'New pricing',
    });
    expect(changed.statusCode).toBe(200);
    const view = data<{
      prices: { month: { amountCents: number } };
      features: string[];
      priceHistory: { amountCents: number; archivedAt: string | null }[];
      activeSubscribers: number;
    }>(changed);
    expect(view.prices.month.amountCents).toBe(1299);
    expect(view.features).toEqual(['Everything in Free', 'Unlimited partner requests']);
    expect(view.activeSubscribers).toBe(1);
    expect(view.priceHistory.find((price) => price.amountCents === 999)?.archivedAt).not.toBeNull();
    expect(stripe.prices.find((price) => price.amountCents === 999)?.archived).toBe(true);
    const subscription = await t.prisma.billingSubscription.findFirstOrThrow({
      where: { userId: amara.id },
    });
    expect(subscription.amountCents).toBe(999);
    const audit = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.billing.' } },
    });
    expect(audit.map((row) => row.action)).toEqual(
      expect.arrayContaining(['admin.billing.plan_updated', 'admin.billing.price_changed']),
    );
  });

  it('keeps the Free plan’s weekly requests and Matching’s limit in step', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const plans = data<{ items: { id: string; isDefault: boolean; limits: object }[] }>(
      await console_('GET', '/admin/billing/plans', admin.token),
    );
    const free = plans.items.find((plan) => plan.isDefault);
    const priced = await console_('PATCH', `/admin/billing/plans/${free?.id}`, admin.token, {
      monthlyPriceCents: 500,
    });
    expect(errorOf(priced).code).toBe('billing.default_plan');
    const changed = await console_('PATCH', `/admin/billing/plans/${free?.id}`, admin.token, {
      limits: { ...free?.limits, partnerRequestsPerWeek: 3 },
    });
    expect(changed.statusCode).toBe(200);
    const matching = t.app.get(MatchingSettingsService);
    matching.invalidate();
    expect((await matching.current()).weeklyRequestLimit).toBe(3);
    // Back to the default for the specs that follow (Matching settings aren't emptied).
    await console_('PATCH', `/admin/billing/plans/${free?.id}`, admin.token, {
      limits: { ...free?.limits, partnerRequestsPerWeek: 5 },
    });
    matching.invalidate();
    expect((await matching.current()).weeklyRequestLimit).toBe(5);
  });

  it('gives and ends a complimentary plan, which unlocks study groups', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const plans = data<{ items: { id: string; key: string }[] }>(
      await console_('GET', '/admin/billing/plans', admin.token),
    );
    const plus = plans.items.find((plan) => plan.key === 'plus');
    const granted = await console_('POST', '/admin/billing/entitlements/overrides', admin.token, {
      userId: amara.id,
      planId: plus?.id,
      days: 30,
      reason: 'Thank you for testing StudiPod',
    });
    expect(granted.statusCode).toBe(201);
    const override = data<{ id: string; status: string; grantedByName: string }>(granted);
    expect(override).toMatchObject({ status: 'active', grantedByName: 'Ada Lovelace' });
    const mine = data<{ plan: { key: string }; source: string }>(
      await me('GET', '/billing/me', amara),
    );
    expect(mine).toMatchObject({ plan: { key: 'plus' }, source: 'complimentary' });
    const user = data<{ source: string; complimentary: { id: string } }>(
      await console_('GET', `/admin/billing/users/${amara.id}`, admin.token),
    );
    expect(user).toMatchObject({ source: 'complimentary', complimentary: { id: override.id } });

    const ended = await console_(
      'POST',
      `/admin/billing/entitlements/overrides/${override.id}/end`,
      admin.token,
      { reason: 'Testing finished' },
    );
    expect(data<{ status: string }>(ended).status).toBe('ended');
    expect(data<{ plan: { key: string } }>(await me('GET', '/billing/me', amara)).plan.key).toBe(
      'free',
    );
  });

  it('refunds part of a payment after the emailed code', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const { subscriptionId, customerId } = await subscribe(amara);
    await webhook('invoice.paid', paidInvoice(subscriptionId, customerId));
    const payment = await t.prisma.billingPayment.findFirstOrThrow({ where: { userId: amara.id } });

    const tooMuch = await console_(
      'POST',
      `/admin/billing/transactions/${payment.id}/refund`,
      admin.token,
      {
        amountCents: 5000,
        reason: 'Charged twice',
      },
    );
    expect(errorOf(tooMuch)).toMatchObject({
      code: 'billing.refund_too_large',
      meta: { refundableCents: 999 },
    });
    const started = await console_(
      'POST',
      `/admin/billing/transactions/${payment.id}/refund`,
      admin.token,
      {
        amountCents: 500,
        reason: 'Charged twice',
      },
    );
    expect(started.statusCode).toBe(201);
    const { challenge } = data<{ challenge: { challengeId: string } }>(started);
    expect(stripe.refunds).toHaveLength(0);
    const confirmed = await console_(
      'POST',
      `/admin/billing/challenges/${challenge.challengeId}/confirm`,
      admin.token,
      { code: actionCode(t, SUPER) },
    );
    expect(confirmed.statusCode).toBe(200);
    expect(data<{ status: string; refundableCents: number }>(confirmed)).toMatchObject({
      status: 'partially_refunded',
      refundableCents: 499,
    });
    expect(stripe.refunds).toEqual([
      expect.objectContaining({ paymentIntentId: `pi_in_e2e_1`, amountCents: 500 }),
    ]);
    const list = data<{ items: { type: string }[] }>(
      await console_('GET', '/admin/billing/transactions', admin.token),
    );
    expect(list.items.map((row) => row.type).sort()).toEqual(['payment', 'refund']);
  });

  it('cancels and resumes a subscription in Stripe, and shows the real dashboard figures', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    await subscribe(amara);
    const page = data<{ items: { id: string }[]; counts: { active: number } }>(
      await console_('GET', '/admin/billing/subscriptions?status=active', admin.token),
    );
    expect(page.counts.active).toBe(1);
    const id = page.items[0]?.id;
    const cancelled = await console_(
      'POST',
      `/admin/billing/subscriptions/${id}/cancel`,
      admin.token,
      {
        reason: 'Asked us by email',
      },
    );
    expect(
      data<{
        cancelAtPeriodEnd: boolean;
        timeline: { kind: string; administratorName: string | null }[];
      }>(cancelled),
    ).toMatchObject({
      cancelAtPeriodEnd: true,
      timeline: expect.arrayContaining([
        expect.objectContaining({ kind: 'cancel_scheduled', administratorName: 'Ada Lovelace' }),
      ]),
    });
    const resumed = await console_(
      'POST',
      `/admin/billing/subscriptions/${id}/resume`,
      admin.token,
      {
        reason: 'Changed their mind',
      },
    );
    expect(data<{ cancelAtPeriodEnd: boolean }>(resumed).cancelAtPeriodEnd).toBe(false);

    const dashboard = data<{
      kpis: {
        activeSubscriptions: { tracked: boolean; value: number };
        monthlyRecurringRevenue: { tracked: boolean; valueCents: number; currency: string };
      };
      recentPayments: { tracked: boolean };
    }>(await console_('GET', '/admin/dashboard', admin.token));
    expect(dashboard.kpis.activeSubscriptions).toEqual({ tracked: true, value: 1 });
    expect(dashboard.kpis.monthlyRecurringRevenue).toEqual({
      tracked: true,
      valueCents: 999,
      currency: 'usd',
    });
    expect(dashboard.recentPayments.tracked).toBe(true);
    const overview = data<{
      mrrCents: number;
      activeSubscriptions: number;
      revenueByMonth: unknown[];
    }>(await console_('GET', '/admin/billing/overview', admin.token));
    expect(overview).toMatchObject({ mrrCents: 999, activeSubscriptions: 1 });
    expect(overview.revenueByMonth).toHaveLength(12);
  });

  it('keeps the earlier Free/Plus switch working through complimentary plans', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const plus = await console_('PATCH', `/admin/users/${amara.id}/plan`, admin.token, {
      plan: 'plus',
      reason: 'Helping us test groups',
    });
    expect(data<{ plan: string }>(plus).plan).toBe('plus');
    expect(
      await t.prisma.billingOverride.count({ where: { userId: amara.id, endedAt: null } }),
    ).toBe(1);
    const free = await console_('PATCH', `/admin/users/${amara.id}/plan`, admin.token, {
      plan: 'free',
      reason: 'Testing finished',
    });
    expect(data<{ plan: string }>(free).plan).toBe('free');
  });

  it('saves billing settings, with the currency fixed to US dollars', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const saved = await console_('PATCH', '/admin/billing/settings', admin.token, {
      gracePeriodDays: 3,
      statementDescriptor: 'STUDIPOD PLUS',
    });
    expect(data<{ settings: object }>(saved).settings).toMatchObject({
      currency: 'usd',
      currencyFixed: true,
      gracePeriodDays: 3,
      statementDescriptor: 'STUDIPOD PLUS',
    });
    const bad = await console_('PATCH', '/admin/billing/settings', admin.token, {
      statementDescriptor: '<script>',
    });
    expect(bad.statusCode).toBe(400);
  });
});
