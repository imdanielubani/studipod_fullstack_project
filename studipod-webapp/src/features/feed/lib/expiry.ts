import { serverNow } from './feed-clock';

/**
 * Posts, reels and partner reels leave the Feed and Reels 24 hours after they were posted.
 * They stay on the person's profile (user decision); only the Feed, the Reels page and the
 * partner reels row and viewer drop them.
 */
export const FEED_LIFETIME_HOURS = 24;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const LIFETIME_MS = FEED_LIFETIME_HOURS * HOUR_MS;

/** Something that was posted: its exact time when known, otherwise its "2 hours ago". */
export type Posted = { ago: string; postedAt?: string };

/**
 * How many hours ago a "… ago" label means: "Just now" and "now" are 0, "9 mins ago" and
 * "9m" are minutes, "an hour ago", "5 hours ago" and "5h" are hours, "Yesterday", "1 day
 * ago" and "3d" are days. A date such as "25 November" is older than any of these.
 */
export function hoursAgo(ago: string): number {
  const label = ago.trim().toLowerCase();
  if (label === '' || label === 'now' || label === 'just now') return 0;
  if (label === 'yesterday') return 24;
  if (label === 'an hour ago' || label === 'a minute ago') return label.includes('hour') ? 1 : 0;
  const match = /^(\d+)\s*(m|mins?|minutes?|h|hours?|d|days?|w|weeks?)\b/.exec(label);
  if (!match) return Number.POSITIVE_INFINITY;
  const amount = Number(match[1]);
  const unit = match[2]!.charAt(0);
  if (unit === 'm') return amount / 60;
  if (unit === 'h') return amount;
  if (unit === 'd') return amount * 24;
  return amount * 24 * 7;
}

/** Whether it was posted less than 24 hours ago, so it still shows in the Feed and Reels. */
export function isFresh(item: Posted, now: number = serverNow()): boolean {
  const hours = item.postedAt
    ? (now - new Date(item.postedAt).getTime()) / HOUR_MS
    : hoursAgo(item.ago);
  return hours < FEED_LIFETIME_HOURS;
}

/** How long until it leaves the Feed: "21h left", then "45m left" in its last hour. */
export type TimeLeft = { unit: 'hours' | 'minutes'; count: number };

/**
 * Time left before it leaves the Feed and Reels, or null once it has (or when the exact time
 * it was posted isn't known). A time ahead of `now` (a clock running behind) counts as now.
 */
export function timeLeft(item: Posted, now: number): TimeLeft | null {
  if (!item.postedAt) return null;
  const posted = Date.parse(item.postedAt);
  if (!Number.isFinite(posted)) return null;
  const left = LIFETIME_MS - Math.max(0, now - posted);
  if (left <= 0) return null;
  if (left >= HOUR_MS) return { unit: 'hours', count: Math.floor(left / HOUR_MS) };
  return { unit: 'minutes', count: Math.max(1, Math.ceil(left / MINUTE_MS)) };
}
