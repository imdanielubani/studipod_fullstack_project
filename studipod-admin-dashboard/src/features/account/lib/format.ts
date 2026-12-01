import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isSameYear,
  isToday,
  isYesterday,
} from 'date-fns';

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

/** "Today, 08:14", "Yesterday, 22:41", "Mon 23 Nov, 10:02" or "23 Nov 2025, 10:02". */
export function formatDayTime(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  const time = format(date, 'HH:mm');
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
