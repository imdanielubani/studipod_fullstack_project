import { format } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type {
  CandidateStatus,
  HistoryEntry,
  TicketPriority,
  TicketStatus,
  TicketTopic,
} from '../api/contract';

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

/** Shown where a ticket has no value (no related session, no device). */
export const NOT_SET = 'Not given';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "19 Jun 2026, 9:38 AM". */
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatClockAt(iso)}`;

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  'awaiting-candidate': 'Pending on candidate',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const STATUS_TONES: Record<TicketStatus, BadgeTone> = {
  open: 'info',
  'awaiting-candidate': 'warning',
  resolved: 'success',
  closed: 'neutral',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  normal: 'Normal',
  low: 'Low',
};

export const PRIORITY_TONES: Record<TicketPriority, BadgeTone> = {
  urgent: 'danger',
  high: 'warning',
  normal: 'info',
  low: 'neutral',
};

/** First-reply targets by priority, for the select's help text. */
export const PRIORITY_TARGETS: Record<TicketPriority, string> = {
  urgent: 'first reply within 1 hour',
  high: 'first reply within 4 hours',
  normal: 'first reply within 8 hours',
  low: 'first reply within 24 hours',
};

export const TOPIC_LABELS: Record<TicketTopic, string> = {
  video: 'Video',
  sessions: 'Sessions',
  partners: 'Study partners',
  billing: 'Billing',
  account: 'Account',
  messages: 'Messages',
  exams: 'Exams',
  other: 'Other',
};

export const CANDIDATE_STATUS_LABELS: Record<CandidateStatus, string> = {
  active: 'Active',
  pending: 'Pending',
  suspended: 'Suspended',
  blocked: 'Blocked',
  deactivated: 'Deactivated',
  'deactivation-requested': 'Deactivation requested',
};

export const CANDIDATE_STATUS_TONES: Record<CandidateStatus, BadgeTone> = {
  active: 'success',
  pending: 'warning',
  suspended: 'danger',
  blocked: 'danger',
  deactivated: 'neutral',
  'deactivation-requested': 'warning',
};

/** "5m", "2h 15m", "3d 4h": how long something has waited. */
export function formatDuration(fromIso: string, now: Date): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(fromIso).getTime()) / MINUTE_MS),
  );
  if (minutes < 1) return 'Just now';
  if (minutes < HOUR_MINUTES) return `${minutes}m`;
  if (minutes < DAY_MINUTES) {
    const hours = Math.floor(minutes / HOUR_MINUTES);
    const rest = minutes % HOUR_MINUTES;
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
  }
  const days = Math.floor(minutes / DAY_MINUTES);
  const hours = Math.floor((minutes % DAY_MINUTES) / HOUR_MINUTES);
  return hours === 0 ? `${days}d` : `${days}d ${hours}h`;
}

/** "5m ago", "2h ago" or the day for older times. */
export function formatAgo(iso: string, now: Date): string {
  const minutes = (now.getTime() - new Date(iso).getTime()) / MINUTE_MS;
  if (minutes < 1) return 'Just now';
  if (minutes < 7 * DAY_MINUTES) return `${formatDuration(iso, now)} ago`;
  return formatDay(iso);
}

/** Up to two initials from a full name ("Grace Wanjiru" → "GW"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = `${words[0]?.[0] ?? ''}${words.length > 1 ? (words.at(-1)?.[0] ?? '') : ''}`;
  return letters.toUpperCase() || '?';
}

/** A history value in words: a status, priority or category label, or a full name. */
function valueText(entry: HistoryEntry, value: string | null): string {
  if (value === null) return 'nothing';
  if (entry.kind === 'status') return STATUS_LABELS[value as TicketStatus] ?? value;
  if (entry.kind === 'priority') return PRIORITY_LABELS[value as TicketPriority] ?? value;
  if (entry.kind === 'topic') return TOPIC_LABELS[value as TicketTopic] ?? value;
  return value;
}

/** One line of the ticket's history ("Kemi Adeyemi assigned it to Grace Okafor"). */
export function historyText(entry: HistoryEntry): string {
  const who = entry.actor?.name ?? 'StudiPod';
  const to = valueText(entry, entry.to);
  const from = valueText(entry, entry.from);
  switch (entry.kind) {
    case 'created':
      return `${who} sent the ticket`;
    case 'assigned':
      return entry.from
        ? `${who} reassigned it from ${from} to ${to}`
        : `${who} assigned it to ${to}`;
    case 'unassigned':
      return entry.from ? `${who} unassigned ${from}` : `${who} unassigned it`;
    case 'status':
      return `${who} changed the status from ${from} to ${to}`;
    case 'priority':
      return `${who} changed the priority from ${from} to ${to}`;
    case 'topic':
      return `${who} changed the category from ${from} to ${to}`;
    case 'replied':
      return `${who} replied`;
    case 'note':
      return `${who} added an internal note`;
    case 'candidate-replied':
      return `${who} replied`;
    case 'reopened':
      return `${who} reopened the ticket`;
    case 'closed-by-candidate':
      return `${who} closed the ticket`;
  }
}
