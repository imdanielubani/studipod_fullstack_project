import { formatClockAt } from '@/lib/utilities/clock';
import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const LOCALE = 'en-GB';

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Whole calendar days between two moments (0 = the same day). */
function daysApart(earlier: number, later: number): number {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / DAY_MS);
}

export type TimeWords = {
  now: string;
  minutes: (count: number) => string;
  hours: (count: number) => string;
  yesterday: string;
};

/**
 * "Just now", "12 min", "3 h" today; then "Yesterday", "Fri" this week, then "4 Nov" (or
 * "04/11" in the numeric date formats).
 */
export function timeAgo(iso: string, now: number, words: TimeWords): string {
  const ms = Date.parse(iso);
  const elapsed = Math.max(0, now - ms);
  const days = daysApart(ms, now);
  if (days <= 0) {
    if (elapsed < MINUTE_MS) return words.now;
    if (elapsed < HOUR_MS) return words.minutes(Math.floor(elapsed / MINUTE_MS));
    return words.hours(Math.floor(elapsed / HOUR_MS));
  }
  if (days === 1) return words.yesterday;
  if (days < 7) return new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(ms);
  return (
    numericDay(localDayParts(new Date(ms)), { withYear: false }) ??
    new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(ms)
  );
}

/**
 * The full date and time, for the row's `<time>` title: "Thu 26 Nov, 7:00 PM" (or
 * "26/11/2026, 7:00 PM": the year too, as a full date).
 */
export function fullTime(iso: string): string {
  const at = new Date(Date.parse(iso));
  const day =
    numericDay(localDayParts(at)) ??
    new Intl.DateTimeFormat(LOCALE, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(at);
  return `${day}, ${formatClockAt(at)}`;
}

/** Day groups on the Notifications page. */
export const DAY_GROUPS = ['today', 'yesterday', 'week', 'older'] as const;
export type DayGroup = (typeof DAY_GROUPS)[number];

export function dayGroupOf(iso: string, now: number): DayGroup {
  const days = daysApart(Date.parse(iso), now);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return 'week';
  return 'older';
}

/** Items in order, split into consecutive day groups (empty groups are left out). */
export function groupByDay<T extends { createdAt: string }>(
  items: readonly T[],
  now: number,
): { group: DayGroup; items: T[] }[] {
  const groups: { group: DayGroup; items: T[] }[] = [];
  for (const item of items) {
    const group = dayGroupOf(item.createdAt, now);
    const last = groups.at(-1);
    if (last?.group === group) last.items.push(item);
    else groups.push({ group, items: [item] });
  }
  return groups;
}
