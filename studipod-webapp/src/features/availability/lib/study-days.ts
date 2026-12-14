import { DAY_SLOTS, type DaySlot, type ExamDay } from '@/features/onboarding/api';
import {
  normaliseDays,
  sortDays,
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
