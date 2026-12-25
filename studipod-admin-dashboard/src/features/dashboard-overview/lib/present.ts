import { format, formatDistanceStrict, isSameDay } from 'date-fns';

import type { HeaderStat } from '@/components/layout/page-header';
import type { BadgeTone } from '@/components/ui/badge';
import { formatUsd } from '@/features/subscription-management/lib/money';
import { formatClockAt } from '@/lib/clock';

import type { DashboardOverview, SupportPriority, SupportTopic } from '../api/contract';

/** Shown in place of a value the platform doesn't record yet. */
export const NOT_TRACKED = 'Not tracked yet';
export const NO_VALUE = 'Not yet';
/** The header strip's values while the overview loads (the header badge says Loading). */
export const LOADING_VALUE = '…';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export type KpiCard = { key: string; label: string; value: string; detail: string };

function percentChange(current: number, previous: number): string | null {
  if (previous === 0) return null;
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return 'same as before';
  return `${Math.abs(change)}% ${change > 0 ? 'more' : 'fewer'}`;
}

function untrackedCard(key: string, label: string): KpiCard {
  return { key, label, value: NO_VALUE, detail: NOT_TRACKED };
}

/** The KPI cards the role can see, in the design's order. Zeros read "Nothing yet". */
export function kpiCards({ kpis }: DashboardOverview): KpiCard[] {
  const cards: KpiCard[] = [];
  const count = (key: string, label: string, value: number, detail: string) =>
    cards.push({
      key,
      label,
      value: formatCount(value),
      detail: value === 0 ? 'Nothing yet' : detail,
    });

  if (kpis.totalUsers) {
    const { value, newLast30Days } = kpis.totalUsers;
    count('totalUsers', 'Total users', value, `${formatCount(newLast30Days)} new in 30 days`);
  }
  if (kpis.activeUsers) {
    const { value, percentOfUsers } = kpis.activeUsers;
    count('activeUsers', 'Active users', value, `This month, ${percentOfUsers}% of users`);
  }
  if (kpis.newRegistrations) {
    const { value, previous30Days } = kpis.newRegistrations;
    const change = percentChange(value, previous30Days);
    count(
      'newRegistrations',
      'New registrations',
      value,
      change ? `Last 30 days, ${change}` : 'Last 30 days',
    );
  }
  if (kpis.activeSubscriptions) {
    if (kpis.activeSubscriptions.tracked) {
      count(
        'activeSubscriptions',
        'Active subscriptions',
        kpis.activeSubscriptions.value,
        'Paying through Stripe now',
      );
    } else {
      cards.push(untrackedCard('activeSubscriptions', 'Active subscriptions'));
    }
  }
  if (kpis.monthlyRecurringRevenue) {
    const mrr = kpis.monthlyRecurringRevenue;
    cards.push(
      mrr.tracked
        ? {
            key: 'monthlyRecurringRevenue',
            label: 'Monthly recurring revenue',
            value: formatUsd(mrr.valueCents),
            detail: mrr.valueCents === 0 ? 'Nothing yet' : 'In US dollars, from subscriptions',
          }
        : untrackedCard('monthlyRecurringRevenue', 'Monthly recurring revenue'),
    );
  }
  if (kpis.studySessions) {
    if (kpis.studySessions.tracked) {
      count(
        'studySessions',
        'Study sessions',
        kpis.studySessions.value,
        'Held in the last 30 days',
      );
    } else {
      cards.push(untrackedCard('studySessions', 'Study sessions'));
    }
  }
  if (kpis.videoMinutes) cards.push(untrackedCard('videoMinutes', 'Video minutes'));
  if (kpis.studyGroups) {
    const { value, suspended } = kpis.studyGroups;
    count(
      'studyGroups',
      'Study groups',
      value,
      suspended === 0 ? 'None suspended' : `${formatCount(suspended)} suspended`,
    );
  }
  if (kpis.openTickets) {
    const { value, overdue } = kpis.openTickets;
    const detail =
      overdue === 0 ? 'None overdue' : `${overdue} ${overdue === 1 ? 'is' : 'are'} overdue`;
    count('openTickets', 'Open tickets', value, detail);
  }
  return cards;
}

/** The glass strip under the header: what is happening right now. */
export function nowStats(overview: DashboardOverview | undefined): HeaderStat[] {
  const now = overview?.now;
  if (!now) return [];
  const stats: HeaderStat[] = [];
  if (now.activeNow) stats.push({ label: 'Active now', value: formatCount(now.activeNow.value) });
  if (now.sessionsInProgress) {
    const value = now.sessionsInProgress.tracked
      ? formatCount(now.sessionsInProgress.value)
      : NO_VALUE;
    stats.push({ label: 'Sessions in progress', value });
  }
  if (now.openTickets) {
    stats.push({ label: 'Open tickets', value: formatCount(now.openTickets.value) });
  }
  return stats;
}

/** A new platform: every recorded figure is zero and nothing has happened yet. */
export function isNewPlatform(overview: DashboardOverview): boolean {
  const counts = [
    overview.now.activeNow?.value,
    overview.now.openTickets?.value,
    overview.kpis.totalUsers?.value,
    overview.kpis.studyGroups?.value,
    overview.kpis.openTickets?.value,
  ].filter((value): value is number => value !== undefined);
  const lists = [overview.pendingTickets?.items.length, overview.activity?.items.length].filter(
    (value): value is number => value !== undefined,
  );
  return counts.length + lists.length > 0 && [...counts, ...lists].every((value) => value === 0);
}

/** Nothing on the dashboard is open to this role. */
export function isHiddenForRole(overview: DashboardOverview): boolean {
  return (
    Object.keys(overview.now).length === 0 &&
    Object.keys(overview.kpis).length === 0 &&
    !overview.pendingTickets &&
    !overview.recentPayments &&
    !overview.failedVideoSessions &&
    !overview.activity
  );
}

export const PRIORITY_BADGES: Record<SupportPriority, { label: string; tone: BadgeTone }> = {
  urgent: { label: 'Urgent', tone: 'danger' },
  high: { label: 'High', tone: 'danger' },
  normal: { label: 'Normal', tone: 'warning' },
  low: { label: 'Low', tone: 'neutral' },
};

export const TOPIC_LABELS: Record<SupportTopic, string> = {
  video: 'Video',
  sessions: 'Sessions',
  partners: 'Partners',
  billing: 'Billing',
  account: 'Account',
  messages: 'Messages',
  exams: 'Exams',
  other: 'Other',
};

/** "TCK-8819, partner was unprofessional" (acronyms such as "MRCEM" keep their case). */
export function ticketTitle(reference: string, subject: string): string {
  const [firstWord = ''] = subject.split(' ');
  const keepCase = firstWord.length > 1 && firstWord === firstWord.toUpperCase();
  const text = keepCase ? subject : subject.charAt(0).toLowerCase() + subject.slice(1);
  return `${reference}, ${text}`;
}

/** "2 days ago", "just now". */
export function age(iso: string, now: Date): string {
  const date = new Date(iso);
  if (now.getTime() - date.getTime() < 60_000) return 'just now';
  return formatDistanceStrict(date, now, { addSuffix: true });
}

/** "9:12 AM" today, otherwise "3 Dec, 9:12 AM". */
export function clockTime(iso: string, now: Date): string {
  const date = new Date(iso);
  return isSameDay(date, now)
    ? formatClockAt(date)
    : `${format(date, 'd MMM')}, ${formatClockAt(date)}`;
}

/** "updated just now", "updated 3 min ago". */
export function updatedAgo(updatedAt: number, now: Date): string {
  const minutes = Math.floor((now.getTime() - updatedAt) / 60_000);
  if (minutes < 1) return 'updated just now';
  if (minutes < 60) return `updated ${minutes} min ago`;
  return `updated ${formatDistanceStrict(updatedAt, now)} ago`;
}

/** Up to two initials from a full name. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return `${first}${last}`.toUpperCase() || '?';
}
