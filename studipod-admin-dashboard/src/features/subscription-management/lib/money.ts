/**
 * Money in the console: everyone pays in US dollars, and the API counts whole cents.
 * Whole dollars show without cents ("$10"); anything else shows two places ("$9.99").
 */

const CENTS_PER_DOLLAR = 100;

const wholeDollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const withCents = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 999 → "$9.99", 1000 → "$10", 123456 → "$1,234.56", -500 → "-$5". */
export function formatUsd(cents: number): string {
  const format = cents % CENTS_PER_DOLLAR === 0 ? wholeDollars : withCents;
  return format.format(cents / CENTS_PER_DOLLAR);
}

/** "$9.99 / month", "$99 / year". */
export function formatUsdPer(cents: number, interval: 'month' | 'year'): string {
  return `${formatUsd(cents)} / ${interval}`;
}

const DOLLARS_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * A dollar amount typed by an administrator ("9.99", "$10", "1,200") in cents, or null when
 * the text isn't an amount. Blank text is null too: callers treat that as "no price".
 */
export function dollarsToCents(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!DOLLARS_PATTERN.test(cleaned)) return null;
  const [whole = '0', fraction = ''] = cleaned.split('.');
  return Number(whole) * CENTS_PER_DOLLAR + Number(fraction.padEnd(2, '0'));
}

/** Cents as the text of a dollars field: 999 → "9.99", 1000 → "10", null → "". */
export function centsToDollarsText(cents: number | null): string {
  if (cents === null) return '';
  const whole = Math.trunc(cents / CENTS_PER_DOLLAR);
  const rest = Math.abs(cents % CENTS_PER_DOLLAR);
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, '0')}`;
}
