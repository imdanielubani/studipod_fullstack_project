import { addDays, format, isSameYear, isToday, isTomorrow, isYesterday } from 'date-fns';

import { formatClockAt } from '@/lib/clock';

const HOUR_MS = 60 * 60 * 1000;

/** Reported items are due four hours after the first report. */
export const REPORT_DUE_HOURS = 4;

/** ISO time `dayOffset` days from `base` (0 today, -1 yesterday) at "HH:MM" local time. */
export function atDay(dayOffset: number, clock: string, base: Date = new Date()): string {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  const day = addDays(base, dayOffset);
  day.setHours(hours, minutes, 0, 0);
  return day.toISOString();
}

export function addHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * HOUR_MS).toISOString();
}

/** "Mon 14 Dec", or "Mon 14 Dec 2025" in another year. */
export function formatFeedDay(iso: string): string {
  const date = new Date(iso);
  return format(date, isSameYear(date, new Date()) ? 'EEE d MMM' : 'EEE d MMM yyyy');
}

/** "Tue 22 Dec 2026" (always with the year, for end dates in popups). */
export const formatLongDay = (iso: string) => format(new Date(iso), 'EEE d MMM yyyy');

/** "Today, 9:12 AM", "Yesterday, 7:05 PM", "Tomorrow, 9:00 AM" or "Mon 14 Dec, 9:10 PM". */
export function formatFeedWhen(iso: string): string {
  const date = new Date(iso);
  const time = formatClockAt(date);
  if (isToday(date)) return `Today, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  if (isTomorrow(date)) return `Tomorrow, ${time}`;
  return `${formatFeedDay(iso)}, ${time}`;
}

/** "today at 9:12 AM", "yesterday at 7:05 PM" or "on Mon 14 Dec at 9:10 PM", inside a sentence. */
export function formatFeedWhenInSentence(iso: string): string {
  const date = new Date(iso);
  const time = formatClockAt(date);
  if (isToday(date)) return `today at ${time}`;
  if (isYesterday(date)) return `yesterday at ${time}`;
  return `on ${formatFeedDay(iso)} at ${time}`;
}

/** End of a pause that starts now and lasts `days` days. */
export function pauseEnd(days: number, from: Date = new Date()): string {
  return addDays(from, days).toISOString();
}

export function isWithinDays(iso: string, days: number, now: Date = new Date()): boolean {
  return now.getTime() - new Date(iso).getTime() <= days * 24 * HOUR_MS;
}
