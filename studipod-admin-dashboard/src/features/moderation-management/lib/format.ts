import { format, isSameYear, isToday, isTomorrow, isYesterday } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  REPEATED_BLOCKS,
  type AdminRef,
  type AppealStatus,
  type BlockContext,
  type BlockSource,
  type CaseBlock,
  type CaseRow,
  type CaseStatus,
  type CaseTimelineEntry,
  type ReportSource,
  type Decision,
  type DecisionKind,
  type ReasonCategory,
  type Severity,
} from '../api/contract';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);
export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`;

/** An administrator's name, or a plain label when their account was deleted. */
export const adminName = (ref: AdminRef | null | undefined) =>
  ref?.fullName ?? 'Deleted administrator';

/** "1 report", "3 reports". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "Today, 11:31 AM", "Yesterday, 10:52 PM", "Tomorrow, 4:31 AM", "20 Nov, 10:15 PM" or "20 Nov 2025, 10:15 PM". */
export function formatWhen(iso: string): string {
  const date = new Date(iso);
  const time = formatClockAt(date);
  if (isToday(date)) return `Today, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  if (isTomorrow(date)) return `Tomorrow, ${time}`;
  return `${format(date, isSameYear(date, new Date()) ? 'd MMM' : 'd MMM yyyy')}, ${time}`;
}

/** formatWhen in a sentence: "today, 11:31 AM". */
export function formatWhenInSentence(iso: string): string {
  const text = formatWhen(iso);
  return /^(Today|Yesterday|Tomorrow)/.test(text)
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;
}

/** "14 Jun" this year, else "14 Jun 2025". */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  return format(date, isSameYear(date, new Date()) ? 'd MMM' : 'd MMM yyyy');
}

/** "9:05 AM". */
export const formatTime = (iso: string) => formatClockAt(iso);

/** "22 Nov 2026" for the watermark. */
export const formatFullDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');

/** "29:58" left on a countdown. */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Where a report was made, as the case shows it. */
export const REPORT_SOURCE_LABELS: Record<ReportSource, string> = {
  partners: 'Find partners',
  messages: 'Messages',
  groups: 'Study groups',
  sessions: 'Session feedback',
  admin: 'Opened by an admin',
};

const REASON_LABELS: Record<string, string> = {
  harassment: 'Harassment',
  offensive: 'Offensive or rude',
  spam: 'Spam',
  fake: 'Fake profile',
  noShow: 'Didn’t show up',
  other: 'Something else',
  // A case only blocks brought in.
  blocked: 'Blocked by a candidate',
};

/** Where in the webapp a candidate blocked someone. */
export const BLOCK_SOURCE_LABELS: Record<BlockSource, string> = {
  partners: 'Find partners',
  discover: 'Discover',
  profile: 'their profile',
  messages: 'Messages',
  requests: 'partner requests',
};

const BLOCK_CONTEXT_LABELS: Record<BlockContext, string> = {
  conversation: 'in their conversation',
  messageRequest: 'when deleting a message request',
  groupChat: 'in a study group chat',
};

/** "Blocked from Messages". */
export function blockTitle(block: Pick<CaseBlock, 'source'>): string {
  return `Blocked from ${BLOCK_SOURCE_LABELS[block.source]}`;
}

/** "In their conversation · sent with a report · today, 9:12 AM · unblocked 18 Dec, 10:01 AM". */
export function blockDetail(
  block: Pick<CaseBlock, 'context' | 'group' | 'withReport' | 'createdAt' | 'unblockedAt'>,
): string {
  const where = block.group
    ? `in study group ${block.group.name}`
    : block.context
      ? BLOCK_CONTEXT_LABELS[block.context]
      : null;
  const parts = [
    where,
    block.withReport ? 'sent with a report' : null,
    formatWhenInSentence(block.createdAt),
    block.unblockedAt ? `unblocked ${formatWhenInSentence(block.unblockedAt)}` : null,
  ].filter((part): part is string => Boolean(part));
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "1 person, not shown", "3 people, not shown". */
export function blockedByLabel(blockersCount: number): string {
  return blockersCount === 0 ? 'No one' : `${plural(blockersCount, 'person', 'people')}, not shown`;
}

/** The flag on a case raised by repeated blocks. */
export const REPEATED_BLOCKS_LABEL = 'Repeated blocks';
export const REPEATED_BLOCKS_TEXT = `Blocked by ${REPEATED_BLOCKS.people} or more different people within ${REPEATED_BLOCKS.days} days, so it was raised to high.`;

/** The queue's second line: "Harassment · 1 block", "Blocked by 3 people". */
export function caseReasonLine(item: Pick<CaseRow, 'reason' | 'blocksCount'>): string {
  if (item.reason === 'blocked') {
    return `Blocked by ${plural(Math.max(1, item.blocksCount), 'person', 'people')}`;
  }
  const label = reasonLabel(item.reason);
  return item.blocksCount > 0 ? `${label} · ${plural(item.blocksCount, 'block')}` : label;
}

/** A report reason or reason category as a label ("Fake profile"). */
export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason.charAt(0).toUpperCase() + reason.slice(1);
}

export const REASON_CATEGORY_OPTIONS: ReadonlyArray<{ value: ReasonCategory; label: string }> = (
  ['harassment', 'offensive', 'spam', 'fake', 'noShow', 'other'] as const
).map((value) => ({ value, label: reasonLabel(value) }));

/** "Harassment in private messages", "Fake profile on their profile", "Blocked by 3 people". */
export function caseTitle(item: Pick<CaseRow, 'reason' | 'where' | 'blocksCount'>): string {
  if (item.reason === 'blocked') return caseReasonLine(item);
  return item.where === 'privateMessages'
    ? `${reasonLabel(item.reason)} in private messages`
    : `${reasonLabel(item.reason)} on their profile`;
}

export const WHERE_LABELS: Record<CaseRow['where'], string> = {
  privateMessages: 'Private messages',
  profile: 'User',
};

export const SEVERITY_BADGES: Record<Severity, { label: string; tone: BadgeTone }> = {
  high: { label: 'High', tone: 'danger' },
  medium: { label: 'Medium', tone: 'warning' },
  low: { label: 'Low', tone: 'neutral' },
};

export const STATUS_BADGES: Record<CaseStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: 'Submitted', tone: 'info' },
  underReview: { label: 'Under review', tone: 'warning' },
  escalated: { label: 'Escalated', tone: 'danger' },
  decided: { label: 'Decided', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export const APPEAL_BADGES: Record<AppealStatus, { label: string; tone: BadgeTone }> = {
  waiting: { label: 'Waiting', tone: 'warning' },
  changed: { label: 'Decision changed', tone: 'info' },
  kept: { label: 'Decision kept', tone: 'neutral' },
};

/** Who handles a case in the queue: escalated ones wait for a Super Admin. */
export function handlerLabel(item: Pick<CaseRow, 'status' | 'assignee'>): string {
  if (item.status === 'escalated') return 'Super Admins';
  return item.assignee?.fullName ?? 'No one yet';
}

export const DECISION_OPTIONS: ReadonlyArray<{
  kind: DecisionKind;
  label: string;
  description: string;
}> = [
  { kind: 'dismiss', label: 'Dismiss', description: 'No rule was broken.' },
  {
    kind: 'warn',
    label: 'Send a warning',
    description: 'They’re told what was wrong. Nothing else changes.',
  },
  {
    kind: 'restrict',
    label: 'Restrict messaging',
    description: 'They can’t send messages for a time.',
  },
  {
    kind: 'suspend',
    label: 'Suspend account',
    description: 'They can’t use StudiPod until an admin reactivates it.',
  },
  {
    kind: 'block',
    label: 'Block account',
    description: 'For serious or repeated harm. They can’t come back.',
  },
];

/** Decisions that need the emailed code. */
export const NEEDS_CODE: ReadonlySet<DecisionKind> = new Set(['restrict', 'suspend', 'block']);

const DECISION_BADGE_TONES: Record<DecisionKind, BadgeTone> = {
  dismiss: 'neutral',
  warn: 'info',
  restrict: 'warning',
  suspend: 'danger',
  block: 'danger',
};

const DECISION_PAST: Record<DecisionKind, string> = {
  dismiss: 'Dismissed',
  warn: 'Warned',
  restrict: 'Restricted',
  suspend: 'Suspended',
  block: 'Blocked',
};

/** "Restricted, 7 days", "Suspended". */
export function decisionLabel(decision: Pick<Decision, 'kind' | 'days'>): string {
  const past = DECISION_PAST[decision.kind];
  return decision.kind === 'restrict' && decision.days
    ? `${past}, ${plural(decision.days, 'day')}`
    : past;
}

export function decisionBadge(decision: Pick<Decision, 'kind' | 'days'>): {
  label: string;
  tone: BadgeTone;
} {
  return { label: decisionLabel(decision), tone: DECISION_BADGE_TONES[decision.kind] };
}

export const DECISION_FILTERS: ReadonlyArray<{ value: DecisionKind | 'all'; label: string }> = [
  { value: 'all', label: 'All decisions' },
  { value: 'dismiss', label: 'Dismissed' },
  { value: 'warn', label: 'Warned' },
  { value: 'restrict', label: 'Restricted' },
  { value: 'suspend', label: 'Suspended' },
  { value: 'block', label: 'Blocked' },
];

/** The "Decision" row on a closed case: "Account suspended". */
export function decisionOutcome(decision: Pick<Decision, 'kind' | 'days'>): string {
  switch (decision.kind) {
    case 'dismiss':
      return 'Dismissed, no rule broken';
    case 'warn':
      return 'Warning sent';
    case 'restrict':
      return `Messaging restricted for ${plural(decision.days ?? 0, 'day')}`;
    case 'suspend':
      return 'Account suspended';
    case 'block':
      return 'Account blocked';
  }
}

/** What a decision changes for the person, shown before it's saved. */
export function decisionEffects(kind: DecisionKind, name: string, days: number): string[] {
  switch (kind) {
    case 'dismiss':
      return [`${name} isn’t told.`, 'It’s kept as an earlier report.'];
    case 'warn':
      return [`${name} is told by email.`, 'It stays on their record.'];
    case 'restrict':
      return [
        `No private messages for ${plural(days, 'day')}.`,
        'They can still join booked sessions.',
        'They’re told by email and can appeal.',
      ];
    case 'suspend':
      return [
        'Signed out everywhere.',
        'Their upcoming sessions are cancelled.',
        'They’re told by email and can appeal.',
      ];
    case 'block':
      return [
        'Signed out and can’t sign in again.',
        'Can’t make a new account with this email.',
        'Their upcoming sessions are cancelled.',
        'They’re told by email and can appeal.',
      ];
  }
}

/** The toast after a decision is saved. */
export function decisionToast(
  kind: DecisionKind,
  name: string,
  number: string,
): { title: string; description: string } {
  switch (kind) {
    case 'dismiss':
      return { title: `${number} dismissed`, description: 'It moved to History.' };
    case 'warn':
      return {
        title: `Warning sent to ${name}`,
        description: 'Close the report when you’re done.',
      };
    case 'restrict':
      return { title: `${name} can’t send messages`, description: 'They were told by email.' };
    case 'suspend':
      return {
        title: `${name} is suspended`,
        description: 'They were signed out and told by email.',
      };
    case 'block':
      return { title: `${name} is blocked`, description: 'They can’t sign in again.' };
  }
}

const TIMELINE_TITLES: Record<CaseTimelineEntry['kind'], string> = {
  submitted: 'Report submitted',
  reportAdded: 'Another person reported it',
  assigned: 'Review started',
  escalated: 'Escalated to Super Admins',
  sentBack: 'Sent back with advice',
  accessOpened: 'Private messages opened',
  accessEnded: 'Private messages hidden again',
  decided: 'Decision saved',
  closed: 'Report closed',
  appealed: 'Appeal received',
  appealAnswered: 'Appeal answered',
  blockAdded: 'A candidate blocked them',
  repeatedBlocks: 'Raised to high for repeated blocks',
};

/** "Daniel Ubani started the review", "Report submitted". */
export function timelineTitle(entry: CaseTimelineEntry): string {
  const who = entry.actor.type === 'admin' ? entry.actor.fullName : null;
  if (!who) return TIMELINE_TITLES[entry.kind];
  switch (entry.kind) {
    case 'assigned':
      return `${who} is handling it`;
    case 'escalated':
      return `${who} escalated it`;
    case 'sentBack':
      return `${who} sent it back`;
    case 'accessOpened':
      return `${who} opened the reported messages`;
    case 'accessEnded':
      return `${who} ended message access`;
    case 'decided':
      return `${who} saved a decision`;
    case 'closed':
      return `${who} closed the report`;
    case 'appealAnswered':
      return `${who} answered the appeal`;
    case 'submitted':
      return `${who} opened the report`;
    case 'reportAdded':
      return `${who} added a report`;
    default:
      return TIMELINE_TITLES[entry.kind];
  }
}

/** True for the "not found" codes this module can get. */
export function isNotFound(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.code === CODES.notFound || error.code === CODES.genericNotFound || error.status === 404)
  );
}

/** "1 Earlier report" / "3 Earlier reports" style labels for the person card. */
export function countLabel(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many;
}

/** "has blocked no one", "has blocked 2 people". */
/** "2 people, not shown", "An administrator", "1 person, not shown, and an administrator". */
export function reportedByLabel(item: {
  reportersCount: number;
  reports: ReadonlyArray<{ source: string }>;
}): string {
  const byAdmin = item.reports.some((report) => report.source === 'admin');
  if (item.reportersCount === 0) return byAdmin ? 'An administrator' : 'No one';
  const people = `${plural(item.reportersCount, 'person', 'people')}, not shown`;
  return byAdmin ? `${people}, and an administrator` : people;
}

/** Whether the reported person blocked one of the people who reported them. */
export function blockedSomeone(hasBlocked: boolean): string {
  return hasBlocked
    ? 'blocked someone who reported them'
    : 'hasn’t blocked anyone who reported them';
}
