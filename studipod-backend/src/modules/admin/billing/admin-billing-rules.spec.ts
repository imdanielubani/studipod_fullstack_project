import type { BillingPlanPrice } from '../../../database/prisma/generated/client';
import { billingLine } from '../dashboard/billing-activity';
import { priceChanges } from './admin-billing-plans.service';
import { revenueByMonth } from './admin-billing.service';

const NOW = new Date('2026-12-26T10:00:00.000Z');
const price = (interval: 'MONTH' | 'YEAR', amountCents: number) =>
  ({ id: interval, interval, amountCents, archivedAt: null }) as BillingPlanPrice;

describe('plan price changes', () => {
  const plus = { prices: [price('MONTH', 999), price('YEAR', 9588)] };

  it('lists only the prices that change', () => {
    expect(priceChanges(plus, { monthlyPriceCents: 999 })).toEqual([]);
    expect(priceChanges(plus, { monthlyPriceCents: 1299 })).toEqual([
      { interval: 'month', from: 999, to: 1299 },
    ]);
    expect(priceChanges(plus, { yearlyPriceCents: null })).toEqual([
      { interval: 'year', from: 9588, to: null },
    ]);
    expect(priceChanges({ prices: [] }, { monthlyPriceCents: 500 })).toEqual([
      { interval: 'month', from: null, to: 500 },
    ]);
  });
});

describe('revenue by month', () => {
  it('gives 12 months oldest first, with this month last', () => {
    const chart = revenueByMonth(
      NOW,
      12,
      [
        { occurredAt: new Date('2026-12-02T00:00:00Z'), amountCents: 999 },
        { occurredAt: new Date('2026-11-30T23:59:00Z'), amountCents: 9588 },
        { occurredAt: new Date('2025-01-01T00:00:00Z'), amountCents: 1 },
      ],
      [{ createdAt: new Date('2026-12-20T00:00:00Z'), amountCents: 500 }],
    );
    expect(chart).toHaveLength(12);
    expect(chart[0]?.month).toBe('2026-01');
    expect(chart.at(-1)).toEqual({ month: '2026-12', revenueCents: 999, refundsCents: 500 });
    expect(chart.at(-2)).toEqual({ month: '2026-11', revenueCents: 9588, refundsCents: 0 });
  });
});

describe('billing activity lines', () => {
  it('describes billing changes without contact details', () => {
    expect(
      billingLine('admin.billing.price_changed', { name: 'Plus', interval: 'month', to: 1299 }),
    ).toBe('Changed the monthly price of Plus to $12.99');
    expect(billingLine('admin.billing.refunded', { amount: '$9.99' })).toBe(
      'Refunded $9.99 to a candidate',
    );
    expect(billingLine('admin.billing.settings_updated', {})).toBe('Changed the billing settings');
    expect(billingLine('admin.billing.unknown', {})).toBeNull();
  });
});
