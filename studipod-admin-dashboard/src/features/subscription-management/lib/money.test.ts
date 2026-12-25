import { describe, expect, it } from 'vitest';

import { centsToDollarsText, dollarsToCents, formatUsd, formatUsdPer } from './money';

describe('formatUsd', () => {
  it('shows cents only when there are some', () => {
    expect(formatUsd(999)).toBe('$9.99');
    expect(formatUsd(1000)).toBe('$10');
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(5)).toBe('$0.05');
    expect(formatUsd(123456)).toBe('$1,234.56');
    expect(formatUsd(9_999_900)).toBe('$99,999');
  });

  it('puts the minus before the dollar sign for refunds', () => {
    expect(formatUsd(-500)).toBe('-$5');
    expect(formatUsd(-999)).toBe('-$9.99');
  });

  it('adds the billing interval', () => {
    expect(formatUsdPer(999, 'month')).toBe('$9.99 / month');
    expect(formatUsdPer(9900, 'year')).toBe('$99 / year');
  });
});

describe('dollarsToCents', () => {
  it('reads what administrators type', () => {
    expect(dollarsToCents('9.99')).toBe(999);
    expect(dollarsToCents('10')).toBe(1000);
    expect(dollarsToCents('$10')).toBe(1000);
    expect(dollarsToCents(' 1,200.5 ')).toBe(120050);
    expect(dollarsToCents('0.07')).toBe(7);
  });

  it('refuses anything that is not an amount', () => {
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('abc')).toBeNull();
    expect(dollarsToCents('9.999')).toBeNull();
    expect(dollarsToCents('-5')).toBeNull();
    expect(dollarsToCents('1e3')).toBeNull();
  });
});

describe('centsToDollarsText', () => {
  it('round-trips with dollarsToCents', () => {
    expect(centsToDollarsText(999)).toBe('9.99');
    expect(centsToDollarsText(1000)).toBe('10');
    expect(centsToDollarsText(1005)).toBe('10.05');
    expect(centsToDollarsText(null)).toBe('');
    for (const cents of [50, 999, 1000, 123456]) {
      expect(dollarsToCents(centsToDollarsText(cents))).toBe(cents);
    }
  });
});
