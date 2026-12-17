import { differenceInCalendarDays, format, isToday, isYesterday } from 'date-fns';
import { formatClockAt } from '@/lib/clock';

import type { DeclineReason } from '../api/contract';

/** 1284 → "1,284". */
export const formatCount = (value: number) => value.toLocaleString('en-GB');

/** "1 candidate", "12 candidates". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "12 Nov 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');

/** "Today, 9:14 AM", "Yesterday, 5:40 PM" or "30 Nov 2026". */
export function formatRecent(iso: string): string {
  const date = new Date(iso);
  if (isToday(date)) return `Today, ${formatClockAt(date)}`;
  if (isYesterday(date)) return `Yesterday, ${formatClockAt(date)}`;
  return formatDay(iso);
}

/** The same as formatRecent, in a sentence: "today, 9:14 AM". */
export function formatRecentInSentence(iso: string): string {
  const text = formatRecent(iso);
  return text.startsWith('Today') || text.startsWith('Yesterday')
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;
}

/** Whole days since a moment: "14 days", "1 day", "Today" ("None" without one). */
export function formatAge(iso: string | null, now = new Date()): string {
  if (!iso) return 'None';
  const days = differenceInCalendarDays(now, new Date(iso));
  if (days <= 0) return 'Today';
  return plural(days, 'day');
}

/** Country names that take "the" in a sentence. */
const NAMES_WITH_THE = new Set([
  'Bahamas',
  'Comoros',
  'Gambia',
  'Maldives',
  'Netherlands',
  'Philippines',
  'Seychelles',
]);

/**
 * A country name as it reads mid-sentence: "the United Kingdom",
 * "the Philippines", but "Nigeria".
 */
export function countryInSentence(name: string): string {
  const takesThe =
    NAMES_WITH_THE.has(name) ||
    /^United\b/.test(name) ||
    /\b(Republic|Islands|Emirates|Kingdom|States)\b/.test(name);
  return takesThe && !name.startsWith('the ') ? `the ${name}` : name;
}

/** Short name for tight spaces: "UK" for the United Kingdom, otherwise the code. */
export function shortCountryName(code: string): string {
  const upper = code.toUpperCase();
  return upper === 'GB' ? 'UK' : upper;
}

export const DECLINE_REASON_LABELS: Record<DeclineReason, string> = {
  'not-supported': 'Not something we support',
  duplicate: 'Already listed under another name',
  'spam-or-unclear': 'Spam or unclear',
};

/** Declined-tab label: "Not an exam we support" / "Not a profession we support". */
export function declineReasonLabel(reason: DeclineReason | null, type: 'exam' | 'profession') {
  if (!reason) return 'Declined';
  if (reason === 'not-supported')
    return `Not ${type === 'exam' ? 'an exam' : 'a profession'} we support`;
  return DECLINE_REASON_LABELS[reason];
}

/** Case-insensitive match on any of the given fields. */
export function matchesQuery(query: string, ...fields: ReadonlyArray<string | null | undefined>) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/** True on phones (below 768px), where toasts use the shorter designed copy. */
export function isPhoneScreen(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches
  );
}
