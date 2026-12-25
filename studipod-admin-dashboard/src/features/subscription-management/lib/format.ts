import { format } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type {
  Interval,
  OverrideRow,
  PlanLimits,
  SubscriptionRow,
  SubscriptionStatus,
  TimelineKind,
} from '../api/contract';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "19 Jun 2026, 9:38 AM". */
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatClockAt(iso)}`;
/** "2026-12" → "Dec 2026". */
export const formatMonth = (month: string) => format(new Date(`${month}-01T00:00:00`), 'MMM yyyy');
/** "2026-12" → "Dec". */
export const formatMonthShort = (month: string) => format(new Date(`${month}-01T00:00:00`), 'MMM');

/** "Showing 1–20 of 46 subscriptions" (or "Showing 3 of 3 subscriptions" on one page). */
export function pageSummary(
  page: number,
  pageSize: number,
  shown: number,
  total: number,
  noun: string,
): string {
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${plural(total, noun)}`;
}

export const INTERVAL_LABELS: Record<Interval, string> = { month: 'Monthly', year: 'Yearly' };

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, { label: string; tone: BadgeTone }> = {
  incomplete: { label: 'Incomplete', tone: 'warning' },
  incomplete_expired: { label: 'Expired', tone: 'neutral' },
  trialing: { label: 'Trial', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  past_due: { label: 'Past due', tone: 'danger' },
  unpaid: { label: 'Unpaid', tone: 'danger' },
  canceled: { label: 'Cancelled', tone: 'neutral' },
  paused: { label: 'Paused', tone: 'warning' },
};

const PAYMENT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  succeeded: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  partially_refunded: { label: 'Partly refunded', tone: 'info' },
  canceled: { label: 'Cancelled', tone: 'neutral' },
};

const REFUND_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  ...PAYMENT_STATUS,
  succeeded: { label: 'Refunded', tone: 'success' },
};

const titleCase = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');

/** A payment or refund status as a label and pill colour; unknown ones still read well. */
export function transactionStatus(
  type: 'payment' | 'refund',
  status: string,
): { label: string; tone: BadgeTone } {
  const table = type === 'refund' ? REFUND_STATUS : PAYMENT_STATUS;
  return table[status] ?? { label: titleCase(status), tone: 'neutral' };
}

export const PAYMENT_STATUS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'succeeded', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'partially_refunded', label: 'Partly refunded' },
];
export const REFUND_STATUS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'succeeded', label: 'Refunded' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'canceled', label: 'Cancelled' },
];

const INVOICE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Open', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  void: { label: 'Void', tone: 'neutral' },
  uncollectible: { label: 'Uncollectible', tone: 'danger' },
};
export const invoiceStatus = (status: string) =>
  INVOICE_STATUS[status] ?? { label: titleCase(status), tone: 'neutral' as BadgeTone };

export const OVERRIDE_STATUS: Record<OverrideRow['status'], { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
  ended: { label: 'Ended', tone: 'neutral' },
};

export const TIMELINE_LABELS: Record<TimelineKind, string> = {
  started: 'Subscription started',
  renewed: 'Renewed',
  payment_failed: 'Payment failed',
  recovered: 'Payment recovered',
  cancel_scheduled: 'Set to cancel at the end of the period',
  resumed: 'Cancellation undone',
  ended: 'Subscription ended',
  plan_changed: 'Plan changed',
};

/** "Renews 3 Jan 2027", "Ends 3 Jan 2027" or "Ended 1 Dec 2026". */
export function renewalLabel(
  row: Pick<SubscriptionRow, 'currentPeriodEnd' | 'cancelAtPeriodEnd' | 'endedAt'>,
): string {
  if (row.endedAt) return `Ended ${formatDay(row.endedAt)}`;
  if (!row.currentPeriodEnd) return 'Not set';
  return `${row.cancelAtPeriodEnd ? 'Ends' : 'Renews'} ${formatDay(row.currentPeriodEnd)}`;
}

/** Until when a complimentary plan runs. */
export const overrideEnds = (row: Pick<OverrideRow, 'expiresAt' | 'endedAt'>) =>
  row.endedAt
    ? `Ended ${formatDay(row.endedAt)}`
    : row.expiresAt
      ? formatDay(row.expiresAt)
      : 'Until ended';

/** "Visa •••• 4242". */
export function cardLabel(brand: string | null, last4: string | null): string {
  if (!brand && !last4) return 'Not recorded';
  const name = brand ? titleCase(brand) : 'Card';
  return last4 ? `${name} •••• ${last4}` : name;
}

/** The candidate, or a note that their account was erased. */
export const ERASED_PERSON = 'Erased account';

/** "AN" from "Amara Nwosu". */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.charAt(0) ?? '') : '';
  return `${first}${last}`.toUpperCase() || '?';
}

// ---------------------------------------------------------------------------
// Plan limits, as candidates read them
// ---------------------------------------------------------------------------

export type LimitRow = { key: keyof PlanLimits; label: string; value: (l: PlanLimits) => string };

export const LIMIT_ROWS: ReadonlyArray<LimitRow> = [
  {
    key: 'partnerRequestsPerWeek',
    label: 'Partner requests a week',
    value: (l) =>
      l.partnerRequestsPerWeek === null ? 'Unlimited' : formatCount(l.partnerRequestsPerWeek),
  },
  {
    key: 'studyGroupsMax',
    label: 'Study groups they can create',
    value: (l) => (l.studyGroupsMax === 0 ? 'Can’t create' : formatCount(l.studyGroupsMax)),
  },
  {
    key: 'videoMinutesPerMonth',
    label: 'Video minutes a month',
    value: (l) =>
      l.videoMinutesPerMonth === null ? 'Unlimited' : formatCount(l.videoMinutesPerMonth),
  },
  {
    key: 'videoFairUseHours',
    label: 'Fair use',
    value: (l) => (l.videoFairUseHours === null ? 'Not set' : plural(l.videoFairUseHours, 'hour')),
  },
  {
    key: 'prioritySupport',
    label: 'Priority support',
    value: (l) => (l.prioritySupport ? 'Included' : 'Not included'),
  },
  {
    key: 'groupMockSize',
    label: 'Group mock exams',
    value: (l) =>
      l.groupMockSize === null
        ? 'Not included'
        : `Up to ${plural(l.groupMockSize, 'person', 'people')}`,
  },
  {
    key: 'examinerPractice',
    label: 'Examiner-marked practice',
    value: (l) => (l.examinerPractice ? 'Included' : 'Not included'),
  },
];
