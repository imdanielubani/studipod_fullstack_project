import type { MyExam } from '@/features/examinations/api/contract';

import { isIsoDate, type IsoDate } from './calendar-dates';
import { EXAM_DAYS, EXAM_NAME, type ExamDay } from './sample-calendar';

/** The exam days the calendar marks: the main exam's name and the days it is sat. */
export type CalendarExams = {
  name: string;
  /** Ascending; never empty. */
  days: readonly ExamDay[];
};

export const SAMPLE_EXAMS: CalendarExams = { name: EXAM_NAME, days: EXAM_DAYS };

/** A saved exam day's start ("13:30"), from the onboarding answers. */
export type ExamDayTime = { date: string; start: string };

/**
 * The main exam's days from My exams (the exam days answered in onboarding, ascending ISO
 * dates), each with its start time when the onboarding answers are at hand. Null when there
 * is no main exam or it has no days yet: the calendar then shows no exam days at all.
 */
export function calendarExamsOf(
  exams: readonly MyExam[],
  times: readonly ExamDayTime[] = [],
): CalendarExams | null {
  const main = exams.find((exam) => exam.isPrimary);
  if (!main) return null;
  const dates = [...new Set(main.examDays.filter(isIsoDate))].sort();
  if (dates.length === 0) return null;
  return {
    name: main.name,
    days: dates.map((date, index) => ({
      id: `${main.id}-day-${index + 1}`,
      date,
      time: times.find((entry) => entry.date === date)?.start ?? null,
      number: index + 1,
    })),
  };
}

/** The exam day that falls on `date`, if any. */
export function examDayOn(exams: CalendarExams | null, date: IsoDate): ExamDay | undefined {
  return exams?.days.find((day) => day.date === date);
}

/** The exam day to point to: the next one still to come, else the last one. */
export function nextExamDay(exams: CalendarExams, today: IsoDate): IsoDate {
  const upcoming = exams.days.find((day) => day.date >= today) ?? exams.days.at(-1);
  // `days` is never empty.
  return (upcoming ?? exams.days[0]!).date;
}
