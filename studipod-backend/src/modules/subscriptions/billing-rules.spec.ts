import type {
  BillingOverride,
  BillingPlanPrice,
  BillingSubscription,
} from '../../database/prisma/generated/client';
import {
  chooseEntitlement,
  overrideInForce,
  subscriptionKeepsPlan,
} from './billing-entitlements.service';
import { formatUsd, monthlyCents } from './billing-money';
import { isForSale, planView, yearlySaving, type PlanRow } from './plan-views';

const NOW = new Date('2026-12-26T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const price = (interval: 'MONTH' | 'YEAR', amountCents: number, archived = false) =>
  ({
    id: `${interval}-${amountCents}`,
    planId: 'plan',
    interval,
    amountCents,
    currency: 'usd',
    stripePriceId: null,
    archivedAt: archived ? NOW : null,
    createdAt: NOW,
  }) as BillingPlanPrice;

const plan = (key: string, position: number, extra: Partial<PlanRow> = {}): PlanRow =>
  ({
    id: key,
    key,
    name: key,
    description: '',
    badge: null,
    comingSoonLabel: null,
    position,
    isVisible: true,
    isDefault: key === 'free',
    partnerRequestsPerWeek: key === 'free' ? 5 : null,
    studyGroupsMax: key === 'free' ? 0 : 10,
    videoMinutesPerMonth: 60,
    videoFairUseHours: null,
    prioritySupport: false,
    groupMockSize: null,
    examinerPractice: false,
    stripeProductId: null,
    updatedById: null,
    createdAt: NOW,
    updatedAt: NOW,
    features: [],
    prices: [],
    ...extra,
  }) as PlanRow;

const subscription = (extra: Partial<BillingSubscription>): BillingSubscription =>
  ({
    id: 'sub',
    planId: 'plus',
    status: 'ACTIVE',
    pastDueSince: null,
    endedAt: null,
    ...extra,
  }) as BillingSubscription;

const override = (extra: Partial<BillingOverride>): BillingOverride =>
  ({
    id: 'ovr',
    planId: 'plus',
    startsAt: new Date(NOW.getTime() - DAY),
    expiresAt: null,
    endedAt: null,
    ...extra,
  }) as BillingOverride;

describe('money', () => {
  it('shows cents only when there are some', () => {
    expect(formatUsd(999)).toBe('$9.99');
    expect(formatUsd(2400)).toBe('$24');
    expect(formatUsd(0)).toBe('$0');
  });

  it('counts a yearly price as a twelfth of monthly revenue', () => {
    expect(monthlyCents(9588, 'YEAR')).toBe(799);
    expect(monthlyCents(999, 'MONTH')).toBe(999);
  });
});

describe('plan views', () => {
  it('works out the yearly saving against twelve months', () => {
    expect(yearlySaving(999, 9588)).toEqual({ cents: 2400, percent: 20 });
    expect(yearlySaving(999, 11988)).toBeNull();
    expect(yearlySaving(null, 9588)).toBeNull();
  });

  it('uses the price that is not archived', () => {
    const plus = plan('plus', 1, { prices: [price('MONTH', 799, true), price('MONTH', 999)] });
    expect(planView(plus).prices.month).toEqual({ amountCents: 999, currency: 'usd' });
  });

  it('sells only paid plans that are not coming soon', () => {
    expect(isForSale(plan('free', 0))).toBe(false);
    expect(isForSale(plan('plus', 1, { prices: [price('MONTH', 999)] }))).toBe(true);
    expect(
      isForSale(plan('premium', 2, { prices: [price('MONTH', 1999)], comingSoonLabel: 'Soon' })),
    ).toBe(false);
    expect(isForSale(plan('plus', 1, { prices: [price('MONTH', 999, true)] }))).toBe(false);
  });
});

describe('entitlements', () => {
  const free = plan('free', 0);
  const plus = plan('plus', 1);
  const premium = plan('premium', 2);
  const plans = new Map([free, plus, premium].map((row) => [row.id, row]));
  const choose = (subs: BillingSubscription[], overrides: BillingOverride[]) =>
    chooseEntitlement({
      defaultPlan: free,
      plans,
      subscriptions: subs,
      overrides,
      graceDays: 7,
      now: NOW,
    });

  it('keeps a past-due plan only within the grace period', () => {
    const recent = subscription({
      status: 'PAST_DUE',
      pastDueSince: new Date(NOW.getTime() - DAY),
    });
    const old = subscription({
      status: 'PAST_DUE',
      pastDueSince: new Date(NOW.getTime() - 8 * DAY),
    });
    expect(subscriptionKeepsPlan(recent, 7, NOW)).toBe(true);
    expect(subscriptionKeepsPlan(old, 7, NOW)).toBe(false);
    expect(subscriptionKeepsPlan(subscription({ status: 'CANCELED' }), 7, NOW)).toBe(false);
    expect(subscriptionKeepsPlan(subscription({ status: 'TRIALING' }), 7, NOW)).toBe(true);
  });

  it('counts a complimentary plan only while it is in force', () => {
    expect(overrideInForce(override({}), NOW)).toBe(true);
    expect(overrideInForce(override({ expiresAt: new Date(NOW.getTime() - 1) }), NOW)).toBe(false);
    expect(overrideInForce(override({ endedAt: NOW }), NOW)).toBe(false);
    expect(overrideInForce(override({ startsAt: new Date(NOW.getTime() + DAY) }), NOW)).toBe(false);
  });

  it('falls back to the default plan', () => {
    expect(choose([], [])).toMatchObject({ source: 'default', plan: { key: 'free' } });
    expect(choose([subscription({ status: 'CANCELED' })], [])).toMatchObject({ source: 'default' });
  });

  it('chooses the higher plan, and the subscription on a tie', () => {
    expect(choose([subscription({})], [override({})])).toMatchObject({
      source: 'subscription',
      plan: { key: 'plus' },
    });
    expect(choose([subscription({})], [override({ planId: 'premium' })])).toMatchObject({
      source: 'complimentary',
      plan: { key: 'premium' },
    });
    expect(choose([], [override({})])).toMatchObject({ source: 'complimentary' });
  });
});
