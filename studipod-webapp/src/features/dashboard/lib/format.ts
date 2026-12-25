import { formatClockMinutes } from '@/lib/utilities/clock';
import { numericDay } from '@/lib/utilities/date-preferences';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * "2027-09-15" → "15 Sep 2027" (by hand: en-GB formatting writes "Sept"), or "15/09/2027" and
 * "2027-09-15" in the other date formats.
 */
export function formatExamDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const numeric = numericDay({ year: year ?? 1970, month: month ?? 1, day: day ?? 1 });
  return numeric ?? `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** "2027-09" → "Sep 2027": the exam month from onboarding. */
export function formatExamMonth(isoMonth: string): string {
  const [year, month] = isoMonth.split('-').map(Number);
  return `${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** 12-hour clock in the viewer's timezone: "7:00 PM". */
export function formatTime(date: Date): string {
  return formatClockMinutes(date.getHours() * 60 + date.getMinutes());
}

/** Short weekday for the date badge: "Thu". */
export function formatWeekday(date: Date): string {
  return WEEKDAYS[date.getDay()] ?? '';
}
