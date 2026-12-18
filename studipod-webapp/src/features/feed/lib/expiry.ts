/**
 * Posts, reels and partner reels leave the Feed and Reels 24 hours after they were posted.
 * They stay on the person's profile (user decision); only the Feed, the Reels page and the
 * partner reels row and viewer drop them.
 */
export const FEED_LIFETIME_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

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
export function isFresh(item: Posted, now: number = Date.now()): boolean {
  const hours = item.postedAt
    ? (now - new Date(item.postedAt).getTime()) / HOUR_MS
    : hoursAgo(item.ago);
  return hours < FEED_LIFETIME_HOURS;
}
