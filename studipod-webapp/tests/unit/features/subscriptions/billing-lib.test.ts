import { describe, expect, it, vi } from 'vitest';

import { BILLING_ERROR_CODES } from '@/features/subscriptions/api/contract';
import { parseCheckoutQuery } from '@/features/subscriptions/components/checkout-route';
import { formatUsd } from '@/features/subscriptions/lib/billing';
import { shellBillingOf } from '@/features/subscriptions/lib/billing-summary';
import { beginCheckout, isSafeRedirect } from '@/features/subscriptions/lib/checkout-flow';
import {
  checkoutResultOf,
  comparisonRows,
  planStatusOf,
  recommendedPlan,
  usageMeters,
} from '@/features/subscriptions/lib/plan-view';
import { ApiError } from '@/lib/api/api-error';

import { FREE, FREE_ME, PLUS, PLUS_ME, PREMIUM } from './fixtures/billing-fixtures';

const apiError = (status: number, code: string) => new ApiError({ status, code, message: code });

describe('US dollars', () => {
  it('shows cents only when there are some', () => {
    expect(formatUsd(999)).toBe('$9.99');
    expect(formatUsd(2400)).toBe('$24');
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(123456)).toBe('$1,234.56');
  });
});

describe('plan status', () => {
  const sub = PLUS_ME.subscription!;

  it('reads Free, active, trialing, past due, cancelling and complimentary', () => {
    expect(planStatusOf(FREE_ME)).toEqual({ kind: 'free' });
    expect(planStatusOf(PLUS_ME)).toMatchObject({ kind: 'active', interval: 'month' });
    expect(
      planStatusOf({ ...PLUS_ME, subscription: { ...sub, status: 'trialing', trialEnd: 'x' } }),
    ).toMatchObject({ kind: 'trialing', trialEndsAt: 'x' });
    expect(
      planStatusOf({
        ...PLUS_ME,
        subscription: { ...sub, status: 'past_due', graceEndsAt: '2027-01-02T00:00:00.000Z' },
      }),
    ).toEqual({ kind: 'pastDue', amountCents: 999, graceEndsAt: '2027-01-02T00:00:00.000Z' });
    expect(planStatusOf({ ...PLUS_ME, subscription: { ...sub, cancelAtPeriodEnd: true } })).toEqual(
      { kind: 'cancelling', endsAt: sub.currentPeriodEnd },
    );
    expect(
      planStatusOf({
        ...PLUS_ME,
        source: 'complimentary',
        subscription: null,
        complimentary: { expiresAt: null, reason: 'Thanks' },
      }),
    ).toEqual({ kind: 'complimentary', expiresAt: null });
    expect(planStatusOf({ ...PLUS_ME, subscription: { ...sub, status: 'canceled' } })).toEqual({
      kind: 'free',
    });
  });
});

describe('usage meters', () => {
  it('counts limited allowances, says Unlimited and never shows untracked video minutes', () => {
    expect(usageMeters(FREE_ME.usage)).toEqual([
      { id: 'partnerRequests', kind: 'limited', used: 1, limit: 5 },
      { id: 'studyGroups', kind: 'notIncluded' },
      { id: 'videoMinutes', kind: 'notTracked', limit: 60, fairUseHours: null },
    ]);
    expect(usageMeters(PLUS_ME.usage)).toEqual([
      { id: 'partnerRequests', kind: 'unlimited', used: 3 },
      { id: 'studyGroups', kind: 'limited', used: 1, limit: 10 },
      { id: 'videoMinutes', kind: 'notTracked', limit: null, fairUseHours: 50 },
    ]);
  });

  it('gives the shell the plan name, requests and no video number while untracked', () => {
    expect(shellBillingOf(FREE_ME)).toEqual({
      planName: 'Free',
      isPaid: false,
      partnerRequests: { used: 1, limit: 5 },
      videoMinutes: { used: null, limit: 60 },
      needsPayment: false,
    });
    const pastDue = {
      ...PLUS_ME,
      subscription: { ...PLUS_ME.subscription!, status: 'past_due' as const },
    };
    expect(shellBillingOf(pastDue)).toMatchObject({ isPaid: true, needsPayment: true });
  });
});

describe('comparing plans', () => {
  it('builds each row from the limits', () => {
    const rows = comparisonRows([FREE, PLUS, PREMIUM]);
    const row = (id: string) => rows.find((entry) => entry.id === id)!.cells;
    expect(row('partnerRequests')).toEqual([
      { kind: 'count', count: 5 },
      { kind: 'unlimited' },
      { kind: 'unlimited' },
    ]);
    expect(row('videoMinutes')[0]).toEqual({ kind: 'count', count: 60 });
    expect(row('videoMinutes')[1]).toEqual({ kind: 'unlimitedFair', hours: 50 });
    expect(row('studyGroups')).toEqual([
      { kind: 'no' },
      { kind: 'count', count: 10 },
      { kind: 'count', count: 10 },
    ]);
    expect(row('groupMocks')[2]).toEqual({ kind: 'count', count: 6 });
    expect(row('examiner')).toEqual([{ kind: 'no' }, { kind: 'no' }, { kind: 'yes' }]);
  });

  it('recommends the plan with a badge that is on sale', () => {
    expect(recommendedPlan([FREE, PLUS, PREMIUM])?.key).toBe('plus');
    expect(recommendedPlan([FREE, PREMIUM])).toBeNull();
  });
});

describe('checkout', () => {
  const input = { planKey: 'plus', interval: 'month' as const };

  it('sends the browser to Stripe Checkout', async () => {
    const startCheckout = vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/c/1' });
    const outcome = await beginCheckout({ startCheckout, openPortal: vi.fn() }, input, true);
    expect(outcome).toEqual({ kind: 'redirect', url: 'https://checkout.stripe.com/c/1' });
    expect(startCheckout).toHaveBeenCalledWith(input);
  });

  it('says payments are not set up, without asking when the settings already say so', async () => {
    const startCheckout = vi.fn();
    expect(await beginCheckout({ startCheckout, openPortal: vi.fn() }, input, false)).toEqual({
      kind: 'notConfigured',
    });
    expect(startCheckout).not.toHaveBeenCalled();

    const refused = vi.fn().mockRejectedValue(apiError(503, BILLING_ERROR_CODES.notConfigured));
    expect(
      await beginCheckout({ startCheckout: refused, openPortal: vi.fn() }, input, true),
    ).toEqual({ kind: 'notConfigured' });
  });

  it('opens the portal for someone already subscribed', async () => {
    const startCheckout = vi
      .fn()
      .mockRejectedValue(apiError(409, BILLING_ERROR_CODES.alreadySubscribed));
    const openPortal = vi.fn().mockResolvedValue({ url: 'https://billing.stripe.com/p/1' });
    expect(await beginCheckout({ startCheckout, openPortal }, input, true)).toEqual({
      kind: 'portal',
      url: 'https://billing.stripe.com/p/1',
    });
  });

  it('reports plans that are not for sale, and other failures', async () => {
    const notForSale = vi.fn().mockRejectedValue(apiError(409, BILLING_ERROR_CODES.planNotForSale));
    expect(
      await beginCheckout({ startCheckout: notForSale, openPortal: vi.fn() }, input, true),
    ).toEqual({ kind: 'notForSale' });
    const broken = vi.fn().mockRejectedValue(apiError(502, BILLING_ERROR_CODES.stripeFailed));
    expect(
      (await beginCheckout({ startCheckout: broken, openPortal: vi.fn() }, input, undefined)).kind,
    ).toBe('failed');
  });

  it('only follows https (or this computer) links', () => {
    expect(isSafeRedirect('https://checkout.stripe.com/c/1')).toBe(true);
    expect(isSafeRedirect('http://localhost:3000/x')).toBe(true);
    expect(isSafeRedirect('http://evil.example.com')).toBe(false);
    expect(isSafeRedirect('javascript:alert(1)')).toBe(false);
    expect(isSafeRedirect('not a url')).toBe(false);
  });

  it('reads the plan and interval from the address, Plus monthly by default', () => {
    expect(parseCheckoutQuery({})).toEqual({ planKey: 'plus', interval: 'month' });
    expect(parseCheckoutQuery({ plan: 'premium', interval: 'year' })).toEqual({
      planKey: 'premium',
      interval: 'year',
    });
    expect(parseCheckoutQuery({ plan: '../x', interval: 'weekly' })).toEqual({
      planKey: 'plus',
      interval: 'month',
    });
  });

  it('knows when a finished checkout has come through', () => {
    expect(checkoutResultOf({ ...PLUS_ME, checkoutStatus: 'complete' })).toBe('success');
    expect(checkoutResultOf({ ...FREE_ME, checkoutStatus: 'complete' })).toBe('pending');
    expect(checkoutResultOf({ ...FREE_ME, checkoutStatus: 'expired' })).toBe('expired');
    expect(checkoutResultOf(FREE_ME)).toBe('pending');
  });
});
