import { DAY_SLOTS, type DaySlot, type ExamDay } from '@/features/onboarding/api';
import { getWeekStart, weekStartIndex, type WeekStart } from '@/lib/utilities/date-preferences';
import {
  addDays,
  daysInMonth,
  normaliseDays,
  parseExamMonth,
  parseIsoDate,
  sortDays,
  toIsoDate,
} from '@/features/onboarding/components/exam-days/exam-days-utils';

/**
 * Study days on the Availability page. They are the same answer the onboarding step "When
 * are you available to study?" saves, so a change here shows there too and the other way
 * round. Dates are ISO strings ("2027-09-15") and compare correctly as text.
 */

export type StudyDaysSplit = {
  /** Days before today: kept as saved, but no longer shown or edited. */
  past: ExamDay[];
  /** Today and later, sorted by date: what the page lists and edits. */
  upcoming: ExamDay[];
};

export function splitStudyDays(days: readonly ExamDay[], today: string): StudyDaysSplit {
  const sorted = sortDays(normaliseDays(days));
  return {
    past: sorted.filter((day) => day.date < today),
    upcoming: sorted.filter((day) => day.date >= today),
  };
}

/** The whole answer to save: earlier days untouched, then the edited ones. */
export function studyDaysToSave(past: readonly ExamDay[], upcoming: readonly ExamDay[]): ExamDay[] {
  return sortDays([...past, ...upcoming]);
}

const keyOf = (day: ExamDay) => `${day.date}|${day.slot}|${day.start}|${day.end}`;

/** Same days with the same times, whatever the order. */
export function isSameStudyDays(a: readonly ExamDay[], b: readonly ExamDay[]): boolean {
  if (a.length !== b.length) return false;
  const left = a.map(keyOf).sort();
  const right = b.map(keyOf).sort();
  return left.every((key, index) => key === right[index]);
}

/**
 * The part of the day most of the days use ("mostly evenings"), or null when there are
 * fewer than two days or two parts are used equally often.
 */
export function mainSlot(days: readonly ExamDay[]): DaySlot | null {
  if (days.length < 2) return null;
  const counts = DAY_SLOTS.map((slot) => ({
    slot,
    count: days.filter((day) => day.slot === slot).length,
  })).sort((a, b) => b.count - a.count);
  const [first, second] = counts;
  if (!first || (second && second.count === first.count)) return null;
  return first.slot;
}

// ---------------------------------------------------------------------------------------
// Weeks

const DAYS_PER_WEEK = 7;

/**
 * The first day of the week the date falls in: the day chosen in Settings › Language &
 * region (Monday unless changed).
 */
export function weekStartOf(iso: string, weekStart: WeekStart = getWeekStart()): string {
  const mondayFirst = (parseIsoDate(iso).getUTCDay() + 6) % DAYS_PER_WEEK;
  return addDays(iso, -((mondayFirst - weekStartIndex(weekStart) + DAYS_PER_WEEK) % DAYS_PER_WEEK));
}

/** The seven dates of the week starting on `first`. */
export function weekDates(first: string): string[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => addDays(first, index));
}

// ---------------------------------------------------------------------------------------
// Repeating every week

/** "For how long" choices: whole weeks, counting the day being repeated. */
export const REPEAT_WEEKS = [4, 8, 12] as const;
export type RepeatChoice = `${(typeof REPEAT_WEEKS)[number]}` | 'exam';

/** Last day of the exam month ("2027-09" → "2027-09-30"), or null when there isn't one. */
export function examMonthEnd(examMonth: string | null | undefined): string | null {
  const month = parseExamMonth(examMonth);
  if (!month) return null;
  return toIsoDate(new Date(Date.UTC(month.year, month.month, daysInMonth(month))));
}

/** The last date a repeat may reach for a choice. */
export function repeatUntil(from: string, choice: RepeatChoice, examEnd: string | null): string {
  if (choice === 'exam') return examEnd ?? from;
  return addDays(from, (Number(choice) - 1) * DAYS_PER_WEEK);
}

/**
 * The same day of the week, part of the day and times, every week after `day` up to and
 * including `until`. Dates that already have a study time are skipped, so their own times
 * stay as they are.
 */
export function weeklyCopies(day: ExamDay, until: string, existing: readonly ExamDay[]): ExamDay[] {
  const taken = new Set(existing.map((item) => item.date));
  const copies: ExamDay[] = [];
  for (let date = addDays(day.date, DAYS_PER_WEEK); date <= until;) {
    if (!taken.has(date)) copies.push({ ...day, date });
    date = addDays(date, DAYS_PER_WEEK);
  }
  return copies;
}

/** A run of the same weekday, part of the day and times, one week apart. */
export type WeeklyPattern = {
  /** First date of the run (also gives the weekday). */
  first: string;
  last: string;
  slot: DaySlot;
  start: string;
  end: string;
  dates: string[];
};

/** Fewer days than this in a row aren't shown as "every week". */
export const MIN_PATTERN_DAYS = 3;

/**
 * Runs of at least three days with the same weekday and times, each a week after the one
 * before, in date order. A gap of a week or more ends a run.
 */
export function weeklyPatterns(days: readonly ExamDay[]): WeeklyPattern[] {
  const runs = new Map<string, ExamDay[][]>();
  for (const day of sortDays(days)) {
    const weekday = parseIsoDate(day.date).getUTCDay();
    const key = `${weekday}|${day.slot}|${day.start}|${day.end}`;
    const groups = runs.get(key) ?? [];
    const current = groups.at(-1);
    const previous = current?.at(-1);
    if (current && previous && addDays(previous.date, DAYS_PER_WEEK) === day.date) {
      current.push(day);
    } else {
      groups.push([day]);
    }
    runs.set(key, groups);
  }
  return [...runs.values()]
    .flat()
    .filter((run) => run.length >= MIN_PATTERN_DAYS)
    .map((run) => {
      const [head] = run as [ExamDay, ...ExamDay[]];
      return {
        first: head.date,
        last: run[run.length - 1]!.date,
        slot: head.slot,
        start: head.start,
        end: head.end,
        dates: run.map((item) => item.date),
      };
    })
    .sort((a, b) => a.first.localeCompare(b.first));
}
