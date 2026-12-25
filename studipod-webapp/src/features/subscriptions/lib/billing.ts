import { isoDayParts, numericDay } from '@/lib/utilities/date-preferences';

/**
 * Plan & billing: money and dates. Everyone pays in US dollars, whatever their country, and
 * amounts arrive from the API as whole cents.
 */

// Money -------------------------------------------------------------------------------------

const DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const WHOLE_DOLLARS = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** "$9.99", and whole dollars without cents: "$24", "$0". */
export function formatUsd(amountCents: number): string {
  return (amountCents % 100 === 0 ? WHOLE_DOLLARS : DOLLARS).format(amountCents / 100);
}

// Dates (local calendar days, kept as YYYY-MM-DD) --------------------------------------------

export function toDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date!);
}

const FORMATS = {
  /** 26 Dec 2026 */
  long: { day: 'numeric', month: 'short', year: 'numeric' },
  /** 26 Dec */
  short: { day: 'numeric', month: 'short' },
  /** Mon 30 Nov */
  weekday: { weekday: 'short', day: 'numeric', month: 'short' },
  /** November 2026 */
  month: { month: 'long', year: 'numeric' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DayStyle = keyof typeof FORMATS;

/**
 * A billing day in words, or in the date format chosen in Settings ("26/12/2026", "26/12",
 * "2026-12-26"). Months ("November 2026") stay words.
 */
export function formatDay(day: string, style: DayStyle): string {
  if (style !== 'month') {
    const numeric = numericDay(isoDayParts(day), { withYear: style === 'long' });
    if (numeric) return numeric;
  }
  return new Intl.DateTimeFormat('en-GB', FORMATS[style]).format(fromDay(day));
}

/** An instant from the API ("2026-12-26T09:00:00Z") as the candidate's local day. */
export function formatInstant(iso: string, style: DayStyle): string {
  return formatDay(toDay(new Date(iso)), style);
}
