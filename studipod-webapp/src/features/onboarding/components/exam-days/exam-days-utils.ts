import { getWeekStart, weekStartIndex, type WeekStart } from '@/lib/utilities/date-preferences';

import { DAY_SLOTS, type DaySlot, type ExamDay } from '../../api';

const DAY_SLOT_SET: ReadonlySet<DaySlot> = new Set(DAY_SLOTS);

/**
 * Plain calendar dates for the Exam days step. Dates are ISO strings ("2027-09-15") and all
 * arithmetic runs in UTC, so the candidate's own timezone never shifts a day.
 */

export type PresetSlot = DaySlot;

/** Hours each part of the day starts with (design: Morning 09:00 – 12:00, and so on). */
export const SLOT_TIMES: Record<PresetSlot, { start: string; end: string }> = {
  morning: { start: '09:00', end: '12:00' },
  afternoon: { start: '13:00', end: '17:00' },
  evening: { start: '18:00', end: '21:00' },
};

/**
 * The hours each part of the day covers. Choosing Morning, Afternoon or Evening starts at
 * the hours above; the candidate then sets their own preferred times inside this window.
 */
export const SLOT_WINDOWS: Record<PresetSlot, { start: string; end: string }> = {
  morning: { start: '06:00', end: '12:00' },
  afternoon: { start: '12:00', end: '18:00' },
  evening: { start: '18:00', end: '23:30' },
};

export const DEFAULT_SLOT: PresetSlot = 'morning';

const MINUTES_PER_STEP = 30;
const MINUTES_PER_DAY = 24 * 60;
const DAY_MS = 86_400_000;

/** "00:00", "00:30" … "23:30": every time option, in 30-minute steps. */
export const TIME_OPTIONS: readonly string[] = Array.from(
  { length: MINUTES_PER_DAY / MINUTES_PER_STEP },
  (_, index) => {
    const minutes = index * MINUTES_PER_STEP;
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  },
);

/**
 * Times offered for a part of the day (its window, ends included). A saved time outside the
 * window is kept in the list so it is never lost silently.
 */
export function timeOptionsFor(slot: DaySlot, current?: string): readonly string[] {
  const { start, end } = SLOT_WINDOWS[slot];
  const inWindow = TIME_OPTIONS.filter((time) => time >= start && time <= end);
  return current && !inWindow.includes(current) ? [...inWindow, current].sort() : inWindow;
}

/** Whether a day still uses its preset's own hours (shown as "morning" rather than a time). */
export function usesPresetHours(day: Pick<ExamDay, 'slot' | 'start' | 'end'>): boolean {
  const preset = SLOT_TIMES[day.slot];
  return day.start === preset.start && day.end === preset.end;
}

/** Monday-first weekday keys, matching the messages. */
export const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export type MonthNumber = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | '11' | '12';

/** A month on screen: year and 0-based month index. */
export type YearMonth = { year: number; month: number };

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function toIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

/** Today in the candidate's own calendar. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  return toIsoDate(new Date(parseIsoDate(iso).getTime() + days * DAY_MS));
}

/** Same day of the month in another month, clamped to that month's length. */
export function addMonths(iso: string, months: number): string {
  const date = parseIsoDate(iso);
  const target = shiftMonth(yearMonthOf(iso), months);
  const day = Math.min(date.getUTCDate(), daysInMonth(target));
  return toIsoDate(new Date(Date.UTC(target.year, target.month, day)));
}

export function yearMonthOf(iso: string): YearMonth {
  const date = parseIsoDate(iso);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

export function shiftMonth({ year, month }: YearMonth, by: number): YearMonth {
  const index = year * 12 + month + by;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

export function daysInMonth({ year, month }: YearMonth): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** "2027-09" (the Exam step's month) → the month to open the calendar on. */
export function parseExamMonth(value: string | null | undefined): YearMonth | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { year: Number(match[1]), month };
}

/**
 * Weeks of the month, from the first day of the week chosen in Settings › Language & region
 * (Monday unless changed). Days outside the month are `null` (the design leaves those cells
 * blank rather than showing the neighbouring month).
 */
export function monthWeeks(
  view: YearMonth,
  weekStart: WeekStart = getWeekStart(),
): (string | null)[][] {
  const first = new Date(Date.UTC(view.year, view.month, 1));
  const leading = (((first.getUTCDay() + 6) % 7) - weekStartIndex(weekStart) + 7) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth(view) }, (_, index) =>
      toIsoDate(new Date(Date.UTC(view.year, view.month, index + 1))),
    ),
  ];
  const trailing = (7 - (cells.length % 7)) % 7;
  const filled = [...cells, ...Array.from({ length: trailing }, () => null)];
  return Array.from({ length: filled.length / 7 }, (_, week) =>
    filled.slice(week * 7, week * 7 + 7),
  );
}

/** Parts for the message-based date formats ("Wed 15 Sep 2027"). */
export function dateParts(iso: string): {
  weekday: WeekdayKey;
  day: number;
  month: MonthNumber;
  year: number;
} {
  const date = parseIsoDate(iso);
  return {
    weekday: WEEKDAY_KEYS[(date.getUTCDay() + 6) % 7] as WeekdayKey,
    day: date.getUTCDate(),
    month: String(date.getUTCMonth() + 1) as MonthNumber,
    year: date.getUTCFullYear(),
  };
}

/** The part of the day a time falls in (used for days saved before the parts existed). */
export function slotForTime(time: string): DaySlot {
  if (time < SLOT_WINDOWS.afternoon.start) return 'morning';
  if (time < SLOT_WINDOWS.evening.start) return 'afternoon';
  return 'evening';
}

/** Saved days with a part of the day this screen no longer offers take the one their start falls in. */
export function normaliseDays(days: readonly ExamDay[]): ExamDay[] {
  return days.map((day) =>
    (DAY_SLOT_SET as ReadonlySet<string>).has(day.slot)
      ? day
      : { ...day, slot: slotForTime(day.start) },
  );
}

export function sortDays(days: readonly ExamDay[]): ExamDay[] {
  return [...days].sort((a, b) => a.date.localeCompare(b.date));
}

export function newExamDay(date: string): ExamDay {
  return { date, slot: DEFAULT_SLOT, ...SLOT_TIMES[DEFAULT_SLOT] };
}

/** "13:30" compares correctly as text because both are zero-padded 24-hour times. */
export function isTimeRangeValid(day: Pick<ExamDay, 'start' | 'end'>): boolean {
  return day.end > day.start;
}

/** "GMT+0", "GMT+1", "GMT-5", "GMT+5:30" for an IANA zone at a moment (now by default). */
export function gmtOffset(timeZone: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((item) => item.type === 'timeZoneName')?.value;
    if (!part || part === 'GMT' || part === 'UTC') return 'GMT+0';
    return part.replace(/^UTC/, 'GMT');
  } catch {
    return 'GMT+0';
  }
}

/** The candidate's saved timezone, or the browser's when none is saved yet. */
export function resolveTimeZone(saved: string | null | undefined): string {
  return saved || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
