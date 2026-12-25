// Online status words shared by Messages and Find partners (cards, Home, profile, My partners,
// Requests), so both read the same: "Online", "Last seen 12 min ago", or "Offline" when the
// time isn't known. Pure: the clock comes in as `now`.

import { formatClockMinutes } from '@/lib/utilities/clock';
import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';

const LOCALE = 'en-GB';
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** "4:33 PM" on the device clock. */
function clockOf(ms: number): string {
  const date = new Date(ms);
  return formatClockMinutes(date.getHours() * 60 + date.getMinutes());
}

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * "Last seen …" words: "just now", "12 min ago", "today at 2:05 PM", "yesterday at 9:30 AM",
 * "on Fri", then "on 4 Nov" ("on 04/11" in the numeric date formats).
 */
export function lastSeenOf(ms: number, now: number = Date.now()): string {
  const ago = Math.max(0, now - ms);
  if (ago < MINUTE_MS) return 'just now';
  if (ago < HOUR_MS) return `${Math.floor(ago / MINUTE_MS)} min ago`;
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / DAY_MS);
  if (days <= 0) return `today at ${clockOf(ms)}`;
  if (days === 1) return `yesterday at ${clockOf(ms)}`;
  if (days < 7) return `on ${new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(ms)}`;
  const day =
    numericDay(localDayParts(new Date(ms)), { withYear: false }) ??
    new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(ms);
  return `on ${day}`;
}

/** What the API says about someone's status, as the viewer may see it. */
export type PresenceFacts = {
  /**
   * False when either person turned off "When you're online or last seen" (or one blocked
   * the other): nothing at all is shown, not even "Offline".
   */
  visible: boolean;
  isOnline: boolean;
  /** ISO time, or null when not known (or hidden). */
  lastSeenAt: string | null;
};

/** Online, offline (with when, if known) or null: show nothing. */
export type PresenceStatus =
  | { readonly state: 'online' }
  | { readonly state: 'offline'; readonly lastSeenMs: number | null }
  | null;

export function presenceStatusOf(facts: PresenceFacts): PresenceStatus {
  if (facts.isOnline) return { state: 'online' };
  if (!facts.visible) return null;
  const parsed = facts.lastSeenAt ? Date.parse(facts.lastSeenAt) : Number.NaN;
  return { state: 'offline', lastSeenMs: Number.isNaN(parsed) ? null : parsed };
}

/** The words, from the "Presence" messages (see usePresenceWords). */
export type PresenceWords = {
  online: string;
  offline: string;
  lastSeen: (when: string) => string;
  /** Screen readers: "Sarah Okafor is online". */
  onlineLabel: (name: string) => string;
  /** "Sarah Okafor is offline". */
  offlineLabel: (name: string) => string;
  /** "Sarah Okafor is offline, last seen 12 min ago". */
  lastSeenLabel: (name: string, when: string) => string;
};

/** "Online", "Last seen 12 min ago", "Offline", or null to show nothing. */
export function presenceText(
  status: PresenceStatus,
  words: PresenceWords,
  now: number = Date.now(),
): string | null {
  if (!status) return null;
  if (status.state === 'online') return words.online;
  return status.lastSeenMs === null
    ? words.offline
    : words.lastSeen(lastSeenOf(status.lastSeenMs, now));
}

/** The same for screen readers, with the person's name; null to say nothing. */
export function presenceLabel(
  status: PresenceStatus,
  name: string,
  words: PresenceWords,
  now: number = Date.now(),
): string | null {
  if (!status) return null;
  if (status.state === 'online') return words.onlineLabel(name);
  return status.lastSeenMs === null
    ? words.offlineLabel(name)
    : words.lastSeenLabel(name, lastSeenOf(status.lastSeenMs, now));
}
