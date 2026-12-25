/**
 * How dates and weeks are shown, from Settings › Language & region (saved to the account):
 * the date format and the first day of the week. Like the 12- or 24-hour clock (clock.ts),
 * the current choice is kept here so every screen reads the same one; ClockFormatBoundary
 * redraws the app when it changes.
 *
 * The date format applies to every day shown on screen, the same way everywhere:
 *
 * | Shown as            | weekday (default)      | numeric       | iso          |
 * | ------------------- | ---------------------- | ------------- | ------------ |
 * | a day with its year | Thu 26 Nov 2026        | 26/11/2026    | 2026-11-26   |
 * | a day in the year   | Thu 26 Nov, 26 Nov     | 26/11         | 2026-11-26   |
 * | a run of days       | 23 – 29 November 2026  | 23/11 – 29/11/2026 | 2026-11-23 – 2026-11-29 |
 *
 * - "weekday" keeps each screen's own words exactly as they were ("Thu 26 Nov",
 *   "Thursday 26 November", "26 November 2026").
 * - "numeric" is day/month(/year) with two-digit days and months; the year is left out where
 *   the screen leaves it out.
 * - "iso" always has the year: ISO 8601 has no everyday form without one, and "11-26" reads
 *   like a range.
 * - In the numeric styles the weekday name in front of a date is dropped, as in the
 *   Settings examples.
 * - Not dates, so never changed: relative words ("Today", "Yesterday", "2h ago", "in 3
 *   days"), a weekday on its own ("Thu", "on Monday"), months on their own ("November 2026",
 *   "Nov"), and machine values (ISO strings sent to the API, input values).
 */

/** "weekday": Thu 26 Nov 2026; "numeric": 26/11/2026; "iso": 2026-11-26. */
export type DateFormat = 'weekday' | 'numeric' | 'iso';
export type WeekStart = 'monday' | 'sunday' | 'saturday';

export const DATE_FORMATS: readonly DateFormat[] = ['weekday', 'numeric', 'iso'];
export const WEEK_STARTS: readonly WeekStart[] = ['monday', 'sunday', 'saturday'];

export const DEFAULT_DATE_FORMAT: DateFormat = 'weekday';
export const DEFAULT_WEEK_START: WeekStart = 'monday';

/** The first day's place in a Monday-first week (Monday 0 … Sunday 6). */
const MONDAY_FIRST_INDEX: Record<WeekStart, number> = { monday: 0, saturday: 5, sunday: 6 };

let currentDateFormat: DateFormat = DEFAULT_DATE_FORMAT;
let currentWeekStart: WeekStart = DEFAULT_WEEK_START;

export function setDateFormat(format: DateFormat): void {
  currentDateFormat = format;
}

export function getDateFormat(): DateFormat {
  return currentDateFormat;
}

export function setWeekStart(weekStart: WeekStart): void {
  currentWeekStart = weekStart;
}

export function getWeekStart(): WeekStart {
  return currentWeekStart;
}

export const isDateFormat = (value: unknown): value is DateFormat =>
  (DATE_FORMATS as readonly unknown[]).includes(value);

export const isWeekStart = (value: unknown): value is WeekStart =>
  (WEEK_STARTS as readonly unknown[]).includes(value);

/** The first day of the week as a Monday-first index (Monday 0 … Sunday 6). */
export function weekStartIndex(weekStart: WeekStart = currentWeekStart): number {
  return MONDAY_FIRST_INDEX[weekStart];
}

/** Monday-first items (weekday names, letters) reordered to start on the chosen day. */
export function inWeekOrder<T>(
  mondayFirst: readonly T[],
  weekStart: WeekStart = currentWeekStart,
): T[] {
  const first = weekStartIndex(weekStart);
  return [...mondayFirst.slice(first), ...mondayFirst.slice(0, first)];
}

const pad = (value: number) => String(value).padStart(2, '0');

/** A calendar day: `month` is 1 (January) to 12. */
export type DayParts = { year: number; month: number; day: number };

/** The local calendar day of a date. */
export function localDayParts(date: Date): DayParts {
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

/** The calendar day of an "YYYY-MM-DD" string (or the date part of an ISO instant). */
export function isoDayParts(iso: string): DayParts {
  const [year = 1970, month = 1, day = 1] = iso.slice(0, 10).split('-').map(Number);
  return { year, month, day };
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** The calendar day an instant falls on in `timeZone` (the browser's own when left out). */
export function dayPartsAt(date: Date, timeZone?: string): DayParts {
  const key = timeZone ?? '';
  let formatter = dayFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(timeZone ? { timeZone } : {}),
    });
    dayFormatters.set(key, formatter);
  }
  const parts = formatter.formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: value('year'), month: value('month'), day: value('day') };
}

/**
 * A day in the numeric styles: "26/11/2026" (or "26/11" with `withYear: false`) and
 * "2026-11-26" (always with its year). Null for "weekday", which each screen words itself.
 */
export function numericDay(
  parts: DayParts,
  { withYear = true }: { withYear?: boolean } = {},
  format: DateFormat = currentDateFormat,
): string | null {
  const day = pad(parts.day);
  const month = pad(parts.month);
  if (format === 'numeric') return withYear ? `${day}/${month}/${parts.year}` : `${day}/${month}`;
  if (format === 'iso') return `${parts.year}-${month}-${day}`;
  return null;
}

/**
 * A full date in the numeric styles: "26/11/2026" or "2026-11-26" for a local calendar day.
 * Null for "weekday" ("Thu 26 Nov 2026"), which each screen words itself.
 */
export function numericDate(date: Date, format: DateFormat = currentDateFormat): string | null {
  return numericDay(localDayParts(date), { withYear: true }, format);
}

/**
 * A run of days in the numeric styles: "23/11 – 29/11/2026" (the year once when both ends
 * share it), "28/12/2026 – 03/01/2027", "2026-11-23 – 2026-11-29". Null for "weekday".
 */
export function numericDayRange(
  from: DayParts,
  to: DayParts,
  { gap = ' – ' }: { gap?: string } = {},
  format: DateFormat = currentDateFormat,
): string | null {
  const last = numericDay(to, { withYear: true }, format);
  if (last === null) return null;
  const first = numericDay(from, { withYear: from.year !== to.year }, format);
  return `${first}${gap}${last}`;
}
