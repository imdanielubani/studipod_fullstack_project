import { formatClockMinutes } from '@/lib/utilities/clock';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2027-09-15" → "15 Sep 2027" (by hand: en-GB formatting writes "Sept"). */
export function formatExamDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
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
