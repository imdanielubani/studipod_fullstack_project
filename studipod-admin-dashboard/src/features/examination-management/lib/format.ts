import { differenceInCalendarDays, format, isToday, isYesterday } from 'date-fns';

import type { DeclineReason } from '../api/contract';

/** 1284 → "1,284". */
export const formatCount = (value: number) => value.toLocaleString('en-GB');

/** "1 candidate", "12 candidates". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "12 Nov 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');

/** "Today, 09:14", "Yesterday, 17:40" or "30 Nov 2026". */
export function formatRecent(iso: string): string {
  const date = new Date(iso);
  if (isToday(date)) return `Today, ${format(date, 'HH:mm')}`;
  if (isYesterday(date)) return `Yesterday, ${format(date, 'HH:mm')}`;
  return formatDay(iso);
}

/** The same as formatRecent, in a sentence: "today, 09:14". */
export function formatRecentInSentence(iso: string): string {
  const text = formatRecent(iso);
  return text.startsWith('Today') || text.startsWith('Yesterday')
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;
}

/** Whole days since a moment: "14 days", "1 day", "Today". */
export function formatAge(iso: string | null, now = new Date()): string {
  if (!iso) return '—';
  const days = differenceInCalendarDays(now, new Date(iso));
  if (days <= 0) return 'Today';
  return plural(days, 'day');
}

/** Regional-indicator flag for a two-letter country code ("GB" → 🇬🇧). */
export function flagEmoji(countryCode: string): string {
  const code = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  const base = 0x1f1e6 - 'A'.charCodeAt(0);
  return String.fromCodePoint(base + code.charCodeAt(0), base + code.charCodeAt(1));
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
