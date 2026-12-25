/**
 * How dates and weeks are shown, from Settings › Language & region (saved to the account):
 * the date format and the first day of the week. Like the 12- or 24-hour clock (clock.ts),
 * the current choice is kept here so every screen reads the same one; ClockFormatBoundary
 * redraws the app when it changes.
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

/**
 * A full date in the numeric styles: "26/11/2026" or "2026-11-26" for a local calendar day.
 * Null for "weekday" ("Thu 26 Nov 2026"), which each screen words itself.
 */
export function numericDate(date: Date, format: DateFormat = currentDateFormat): string | null {
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = String(date.getFullYear());
  if (format === 'numeric') return `${day}/${month}/${year}`;
  if (format === 'iso') return `${year}-${month}-${day}`;
  return null;
}
