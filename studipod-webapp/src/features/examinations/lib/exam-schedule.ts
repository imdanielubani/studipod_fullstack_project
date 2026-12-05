import type { MyExam } from '../api/contract';

/** When the candidate sits an exam, as far as they've told us. */
export type ExamSchedule =
  { kind: 'day'; date: string } | { kind: 'month'; month: string } | { kind: 'none' };

/** "2027-09-15" for a local date. */
function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The exam day to show: the next one still to come, else the last one (the exam has
 * passed). Without days, the month chosen in onboarding; without that, nothing.
 */
export function examSchedule(
  exam: Pick<MyExam, 'examDays' | 'examMonth'>,
  now: Date,
): ExamSchedule {
  const today = isoDay(now);
  const next = exam.examDays.find((day) => day >= today) ?? exam.examDays.at(-1);
  if (next) return { kind: 'day', date: next };
  if (exam.examMonth) return { kind: 'month', month: exam.examMonth };
  return { kind: 'none' };
}
