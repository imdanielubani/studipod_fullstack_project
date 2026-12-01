import type { SelectOption } from '@/components/ui/select-field';

/** How many months the Exam month field offers, starting with the current month. */
export const EXAM_MONTH_COUNT = 24;

/** Countries whose English name takes "the" ("Showing exams in the United Kingdom"). */
const COUNTRIES_WITH_ARTICLE = new Set([
  'AE',
  'BS',
  'CD',
  'CF',
  'CG',
  'DO',
  'GB',
  'GM',
  'KM',
  'KY',
  'MH',
  'MV',
  'NL',
  'PH',
  'SB',
  'US',
  'VA',
]);

export type CountryLabel = { country: string; article: 'the' | 'none' };

/** "United Kingdom" with its article, for the subtitle and loading line. */
export function countryLabel(code: string, locale: string): CountryLabel {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return {
    country: names.of(code) ?? code,
    article: COUNTRIES_WITH_ARTICLE.has(code.toUpperCase()) ? 'the' : 'none',
  };
}

export function countryName(code: string, locale: string): string {
  return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
}

function monthDate(value: string): Date {
  return new Date(`${value}-01T00:00:00Z`);
}

function monthValue(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "September 2027" (`long`) or "Sep 2027" (`short`) for a "2027-09" value. */
export function formatMonth(value: string, locale: string, style: 'long' | 'short'): string {
  const parts = new Intl.DateTimeFormat(locale, {
    month: style,
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(monthDate(value));
  return parts
    .map((part) =>
      // British English abbreviates September as "Sept"; the design uses three letters.
      part.type === 'month' && style === 'short' && locale.startsWith('en')
        ? part.value.slice(0, 3)
        : part.value,
    )
    .join('');
}

/** The next 24 months from `today` ("2027-09" → "September 2027"). */
export function monthOptions(today: Date, locale: string): SelectOption[] {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), 1);
  return Array.from({ length: EXAM_MONTH_COUNT }, (_, offset) => {
    const date = new Date(start);
    date.setUTCMonth(date.getUTCMonth() + offset);
    const value = monthValue(date);
    return { value, label: formatMonth(value, locale, 'long') };
  });
}

/** Adds a saved month that is outside the offered range, so the field can still show it. */
export function withMonth(
  options: readonly SelectOption[],
  value: string | null,
  locale: string,
): readonly SelectOption[] {
  if (!value || options.some((option) => option.value === value)) return options;
  return [{ value, label: formatMonth(value, locale, 'long') }, ...options];
}
