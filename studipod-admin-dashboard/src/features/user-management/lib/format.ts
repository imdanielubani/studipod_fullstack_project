import { differenceInCalendarDays, format, isToday, isYesterday } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type { Plan, UserStatus } from '../api/contract';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAYS_IN_WEEK = 7;
const DAYS_IN_MONTH = 30;

export const formatCount = (value: number) => value.toLocaleString('en-GB');

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "Chiamaka’s"; names ending in s get a bare apostrophe ("James’"). */
export const possessive = (name: string) => (name.endsWith('s') ? `${name}’` : `${name}’s`);

/** "22 December". */
export const formatDayMonth = (iso: string) => format(new Date(iso), 'd MMMM');
/** "20 December 2026". */
export const formatLongDay = (iso: string) => format(new Date(iso), 'd MMMM yyyy');
/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "9:38 AM". */
export const formatTime = (iso: string) => formatClockAt(iso);

/**
 * Last active, as in the users table: "Online now", "3 h ago", "Today, 8:57 AM",
 * "Yesterday", "3 days ago", "1 week ago", "2 months ago". Null is "Never".
 */
export function formatLastActive(iso: string | null, isOnline: boolean, now = new Date()): string {
  if (isOnline) return 'Online now';
  if (!iso) return 'Never';
  const at = new Date(iso);
  const elapsed = now.getTime() - at.getTime();
  if (elapsed < HOUR_MS) return `${Math.max(1, Math.floor(elapsed / MINUTE_MS))} min ago`;
  if (elapsed < 4 * HOUR_MS) return `${Math.floor(elapsed / HOUR_MS)} h ago`;
  if (isToday(at)) return `Today, ${formatClockAt(at)}`;
  if (isYesterday(at)) return 'Yesterday';
  const days = differenceInCalendarDays(now, at);
  if (days < DAYS_IN_WEEK) return `${days} days ago`;
  if (days < DAYS_IN_MONTH) return plural(Math.floor(days / DAYS_IN_WEEK), 'week') + ' ago';
  const months = Math.max(1, Math.floor(days / DAYS_IN_MONTH));
  return months < 12
    ? `${plural(months, 'month')} ago`
    : `${plural(Math.floor(months / 12), 'year')} ago`;
}

/** "Today, 9:28 AM" / "Yesterday, 6:02 PM" / "4 Nov 2026" (activity timestamps). */
export function formatStamp(iso: string): string {
  const at = new Date(iso);
  if (isToday(at)) return `Today, ${formatClockAt(at)}`;
  if (isYesterday(at)) return `Yesterday, ${formatClockAt(at)}`;
  return format(at, 'd MMM yyyy');
}

export const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Active',
  pending: 'Pending verification',
  suspended: 'Suspended',
  blocked: 'Blocked',
  'deactivation-requested': 'Deactivation requested',
  deactivated: 'Deactivated',
};

export const STATUS_TONES: Record<UserStatus, BadgeTone> = {
  active: 'success',
  pending: 'warning',
  suspended: 'danger',
  blocked: 'neutral',
  'deactivation-requested': 'neutral',
  deactivated: 'neutral',
};

export const PLAN_LABELS: Record<Plan, string> = { free: 'Free', plus: 'Plus' };
export const PLAN_TONES: Record<Plan, BadgeTone> = { free: 'neutral', plus: 'brand' };
