// US dollar amounts in words for emails, notices and the audit log. Amounts are kept in
// cents everywhere; this is the only place they become "$9.99".

const DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const WHOLE_DOLLARS = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** "$9.99", and whole dollars without cents: "$24", "$0". Negative amounts keep their sign. */
export function formatUsd(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  return (safe % 100 === 0 ? WHOLE_DOLLARS : DOLLARS).format(safe / 100);
}

/** Monthly recurring revenue of one subscription: a yearly price counts a twelfth. */
export function monthlyCents(amountCents: number, interval: 'MONTH' | 'YEAR'): number {
  return interval === 'YEAR' ? Math.round(amountCents / 12) : amountCents;
}

/** "26 Dec 2026" in UTC, for emails. */
export function formatBillingDay(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
