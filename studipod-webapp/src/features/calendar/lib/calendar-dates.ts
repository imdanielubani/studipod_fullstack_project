import {
  getWeekStart,
  inWeekOrder,
  numericDate,
  weekStartIndex,
  type WeekStart,
} from '@/lib/utilities/date-preferences';

/**
 * Calendar dates as plain "YYYY-MM-DD" strings, worked out in UTC so a day never shifts with
 * the viewer's timezone. Today and the time now come from calendar-clock. Weeks start on the
 * day chosen in Settings › Language & region (Monday unless changed).
 */
export type IsoDate = string;

export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const WEEKDAYS_LONG = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAY_MS = 86_400_000;

type Parts = { year: number; month: number; day: number };

function partsOf(iso: IsoDate): Parts {
  const [year = 1970, month = 1, day = 1] = iso.split('-').map(Number);
  return { year, month, day };
}

function utcOf(iso: IsoDate): Date {
  const { year, month, day } = partsOf(iso);
  return new Date(Date.UTC(year, month - 1, day));
}

function isoOf(date: Date): IsoDate {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isoOf(utcOf(value)) === value;
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return isoOf(new Date(utcOf(iso).getTime() + days * DAY_MS));
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((utcOf(to).getTime() - utcOf(from).getTime()) / DAY_MS);
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayIndex(iso: IsoDate): number {
  return (utcOf(iso).getUTCDay() + 6) % 7;
}

/** The first day of the week `iso` is in: the chosen week start on or before it. */
export function startOfWeek(iso: IsoDate, weekStart: WeekStart = getWeekStart()): IsoDate {
  return addDays(iso, -((weekdayIndex(iso) - weekStartIndex(weekStart) + 7) % 7));
}

export function weekOf(iso: IsoDate, weekStart: WeekStart = getWeekStart()): IsoDate[] {
  const first = startOfWeek(iso, weekStart);
  return Array.from({ length: 7 }, (_, index) => addDays(first, index));
}

/** "Mon" to "Sun", starting on the chosen first day of the week. */
export function weekdaysInOrder(weekStart: WeekStart = getWeekStart()): string[] {
  return inWeekOrder(WEEKDAYS_SHORT, weekStart);
}

export function startOfMonth(iso: IsoDate): IsoDate {
  const { year, month } = partsOf(iso);
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

/** The first of the month `months` away. */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const { year, month } = partsOf(iso);
  return isoOf(new Date(Date.UTC(year, month - 1 + months, 1)));
}

export function isSameMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/**
 * Six weeks from the first day of the week on or before the 1st, so every month has the
 * same height.
 */
export function monthGrid(iso: IsoDate, weekStart: WeekStart = getWeekStart()): IsoDate[] {
  const first = startOfWeek(startOfMonth(iso), weekStart);
  return Array.from({ length: 42 }, (_, index) => addDays(first, index));
}

export function dayOfMonth(iso: IsoDate): number {
  return partsOf(iso).day;
}

/** "Thu" */
export function shortWeekday(iso: IsoDate): string {
  return WEEKDAYS_SHORT[weekdayIndex(iso)] ?? '';
}

/** "Thursday" */
export function longWeekday(iso: IsoDate): string {
  return WEEKDAYS_LONG[weekdayIndex(iso)] ?? '';
}

/** "Thu 26 Nov" */
export function shortDate(iso: IsoDate): string {
  const { month, day } = partsOf(iso);
  return `${shortWeekday(iso)} ${day} ${MONTHS_SHORT[month - 1] ?? ''}`;
}

/** "Wed 15 Sep 2027" */
export function shortDateWithYear(iso: IsoDate): string {
  return `${shortDate(iso)} ${partsOf(iso).year}`;
}

/**
 * A full date in the format chosen in Settings: "Wed 15 Sep 2027" (as `shortDateWithYear`),
 * "15/09/2027" or "2027-09-15".
 */
export function preferredDate(iso: IsoDate): string {
  const { year, month, day } = partsOf(iso);
  return numericDate(new Date(year, month - 1, day)) ?? shortDateWithYear(iso);
}

/** "Thursday 26 November" */
export function longDate(iso: IsoDate): string {
  const { month, day } = partsOf(iso);
  return `${longWeekday(iso)} ${day} ${MONTHS_LONG[month - 1] ?? ''}`;
}

/** "Thursday 26 November 2026" */
export function longDateWithYear(iso: IsoDate): string {
  return `${longDate(iso)} ${partsOf(iso).year}`;
}

/** "November 2026" */
export function monthLabel(iso: IsoDate): string {
  const { year, month } = partsOf(iso);
  return `${MONTHS_LONG[month - 1] ?? ''} ${year}`;
}

/**
 * The week's range. Long: "23 – 29 November 2026", "30 November – 6 December 2026",
 * "28 December 2026 – 3 January 2027". Short (tablet): "23–29 Nov 2026".
 */
export function weekRangeLabel(
  iso: IsoDate,
  isShort = false,
  weekStart: WeekStart = getWeekStart(),
): string {
  const days = weekOf(iso, weekStart);
  const first = partsOf(days[0] ?? iso);
  const last = partsOf(days[6] ?? iso);
  const months = isShort ? MONTHS_SHORT : MONTHS_LONG;
  const gap = isShort ? '–' : ' – ';
  const firstMonth = months[first.month - 1] ?? '';
  const lastMonth = months[last.month - 1] ?? '';
  if (first.year !== last.year) {
    return `${first.day} ${firstMonth} ${first.year}${gap}${last.day} ${lastMonth} ${last.year}`;
  }
  if (first.month !== last.month) {
    return `${first.day} ${firstMonth}${gap}${last.day} ${lastMonth} ${last.year}`;
  }
  return `${first.day}${gap}${last.day} ${lastMonth} ${last.year}`;
}

/** "19:00" to minutes after midnight. */
export function toMinutes(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Minutes after midnight to "19:00", wrapping round the day. */
export function toClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const minutes = String(wrapped % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}
