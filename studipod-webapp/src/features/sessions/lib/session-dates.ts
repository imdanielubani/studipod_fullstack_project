import {
  daysBetween,
  dayLabel,
  isIsoDate,
  startOfWeek,
  toMinutes,
  type IsoDate,
} from '@/features/calendar/lib/calendar-dates';

import { nowMinutes, today as clockToday } from '@/features/calendar/lib/calendar-clock';
import { formatDatesInText } from '@/lib/utilities/date-text';

import type { UpcomingGroup, UpcomingSession } from './session-model';

/**
 * Sessions keep dates as short labels ("Sat 12 Dec"). These helpers read them back as dates.
 * Screens show them with `showDates`, in the date format chosen in Settings.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sat 12 Dec" for a date: the label kept, shown in the chosen format by `showDates`. */
export function labelOf(date: IsoDate): string {
  return dayLabel(date);
}

/**
 * A session label, or text holding some ("Wed 25 Nov, 8:22 PM", "today at 5:07 PM"), in the
 * date format chosen in Settings: "25/11, 8:22 PM" or "2026-11-25, 8:22 PM". Unchanged with
 * the default "weekday" format.
 */
export function showDates(text: string): string {
  const [year = 1970, month = 1, day = 1] = clockToday().split('-').map(Number);
  return formatDatesInText(text, { near: new Date(year, month - 1, day) });
}

/** The date a label means: the one with that day and month nearest to `near`. */
export function isoOfLabel(label: string, near: IsoDate): IsoDate | null {
  const [, dayText, monthText] = label.trim().split(/\s+/);
  const month = MONTHS.indexOf(monthText ?? '') + 1;
  const day = Number(dayText);
  if (month === 0 || !Number.isInteger(day)) return null;
  const year = Number(near.slice(0, 4));
  const candidates = [year - 1, year, year + 1]
    .map((y) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
    .filter(isIsoDate);
  let best: IsoDate | null = null;
  for (const candidate of candidates) {
    if (!best || Math.abs(daysBetween(near, candidate)) < Math.abs(daysBetween(near, best))) {
      best = candidate;
    }
  }
  return best;
}

/** Where a session on `date` sits in Upcoming: today, later this week (to Sunday), next week, later. */
export function groupFor(date: IsoDate, today: IsoDate): UpcomingGroup {
  if (date === today) return 'today';
  const weeks = daysBetween(startOfWeek(today), startOfWeek(date)) / 7;
  if (weeks <= 0) return 'thisWeek';
  return weeks === 1 ? 'nextWeek' : 'later';
}

/** A session today whose end time has passed: there is nothing left to join. */
export function hasEnded(session: Pick<UpcomingSession, 'isToday' | 'end'>): boolean {
  return session.isToday && nowMinutes() >= toMinutes(session.end);
}

/** When a session starts: its exact time from the API, or its date label and start. */
export function startOf(
  session: Pick<UpcomingSession, 'date' | 'start' | 'live'>,
  today: IsoDate,
): Date | null {
  if (session.live) return new Date(session.live.startsAt);
  const date = isoOfLabel(session.date, today);
  if (!date) return null;
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = session.start.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/**
 * The late-cancellation window: from when cancelling counts against you ("17:00"), and
 * whether that's already passed.
 */
export function lateCancellation(
  session: Pick<UpcomingSession, 'date' | 'start' | 'live'>,
  today: IsoDate,
  hours: number,
  now: Date = new Date(),
): { from: string; isLate: boolean } {
  const start = startOf(session, today);
  if (!start) return { from: session.start, isLate: false };
  const from = new Date(start.getTime() - hours * 3_600_000);
  const clock = `${String(from.getHours()).padStart(2, '0')}:${String(from.getMinutes()).padStart(2, '0')}`;
  return { from: clock, isLate: now.getTime() >= from.getTime() };
}
