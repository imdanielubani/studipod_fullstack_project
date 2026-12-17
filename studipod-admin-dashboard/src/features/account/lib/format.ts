import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isSameYear,
  isToday,
  isYesterday,
} from 'date-fns';
import { formatClockAt } from '@/lib/clock';

const JUST_NOW_MS = 60_000;

/** "West Africa Time (UTC+1)" for "Africa/Lagos". Falls back to the IANA name. */
export function formatTimeZone(timeZone: string, date: Date = new Date()): string {
  try {
    const part = (timeZoneName: Intl.DateTimeFormatOptions['timeZoneName']) =>
      new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName })
        .formatToParts(date)
        .find((item) => item.type === 'timeZoneName')?.value ?? '';
    const name = part('longGeneric');
    const offset = part('shortOffset').replace(/^GMT/, 'UTC') || 'UTC';
    return name ? `${name} (${offset === 'UTC' ? 'UTC+0' : offset})` : timeZone;
  } catch {
    return timeZone;
  }
}

/** "Today" or "12 Jan 2026". */
export function formatDay(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  return differenceInCalendarDays(now, date) === 0 ? 'Today' : format(date, 'd MMM yyyy');
}

/** "Today, 8:14 AM", "Yesterday, 10:41 PM", "Mon 23 Nov, 10:02 AM" or "23 Nov 2025, 10:02 AM". */
export function formatDayTime(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  const time = formatClockAt(date);
  if (isToday(date)) return `Today, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  return isSameYear(date, now)
    ? `${format(date, 'EEE d MMM')}, ${time}`
    : `${format(date, 'd MMM yyyy')}, ${time}`;
}

/** "Just now" within the last minute, otherwise as formatDayTime. */
export function formatMoment(value: string, now: Date = new Date()): string {
  return now.getTime() - Date.parse(value) < JUST_NOW_MS ? 'Just now' : formatDayTime(value, now);
}

/** "Active now" for this device, otherwise "Just now", "2 hours ago", "3 days ago". */
export function formatLastActive(
  value: string,
  isCurrent: boolean,
  now: Date = new Date(),
): string {
  if (isCurrent) return 'Active now';
  if (now.getTime() - Date.parse(value) < JUST_NOW_MS) return 'Just now';
  return `${formatDistanceToNowStrict(new Date(value))} ago`;
}

/** "Last changed 42 days ago · must be changed every 90 days". */
export function describePasswordAge(
  lastChangedAt: string,
  maxAgeDays: number,
  now: Date = new Date(),
): string {
  const days = Math.max(0, differenceInCalendarDays(now, new Date(lastChangedAt)));
  const age = days === 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`;
  const rule =
    days >= maxAgeDays ? 'overdue, change it now' : `must be changed every ${maxAgeDays} days`;
  return `Last changed ${age} · ${rule}`;
}

/** "1 other session" / "2 other sessions". */
export function otherSessions(count: number): string {
  return count === 1 ? '1 other session' : `${count} other sessions`;
}

/** A password needs attention once this many days or fewer are left before it expires. */
export const PASSWORD_EXPIRY_WARNING_DAYS = 14;

export type PasswordHealth = {
  status: 'healthy' | 'expiring' | 'expired';
  /** Whole calendar days since the last change (never negative). */
  daysSinceChange: number;
  /** Days left before the password must be changed (0 once expired). */
  daysLeft: number;
};

/** Healthy, expiring soon (14 days or fewer left) or expired, from the last change and the policy. */
export function passwordHealth(
  lastChangedAt: string,
  maxAgeDays: number,
  now: Date = new Date(),
): PasswordHealth {
  const daysSinceChange = Math.max(0, differenceInCalendarDays(now, new Date(lastChangedAt)));
  const daysLeft = Math.max(0, maxAgeDays - daysSinceChange);
  const status =
    daysLeft === 0 ? 'expired' : daysLeft <= PASSWORD_EXPIRY_WARNING_DAYS ? 'expiring' : 'healthy';
  return { status, daysSinceChange, daysLeft };
}

/** "Changed today", "Changed 1 day ago", "Changed 42 days ago". */
export function describeDaysSinceChange(days: number): string {
  if (days === 0) return 'Changed today';
  return days === 1 ? 'Changed 1 day ago' : `Changed ${days} days ago`;
}

/** The `limit` most recent items by their `at` time, newest first. Leaves the input as it is. */
export function mostRecent<T extends { at: string }>(items: ReadonlyArray<T>, limit: number): T[] {
  return [...items].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}
