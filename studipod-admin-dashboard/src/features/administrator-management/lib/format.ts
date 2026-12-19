import { format, formatDistanceToNowStrict } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatClockAt } from '@/lib/clock';

import type { AdministratorFilter, AdministratorRow, AdministratorStatus } from '../api/contract';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** "19 Jun 2026". */
export const formatDay = (iso: string) => format(new Date(iso), 'd MMM yyyy');
/** "19 Jun 2026, 9:38 AM". */
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatClockAt(iso)}`;
/** "3 hours ago". */
export const formatAgo = (iso: string) =>
  `${formatDistanceToNowStrict(new Date(iso), { addSuffix: true })}`;

export const STATUS_LABELS: Record<AdministratorStatus, string> = {
  active: 'Active',
  invited: 'Invited',
  suspended: 'Suspended',
  no_role: 'No role',
};

export const STATUS_TONES: Record<AdministratorStatus, BadgeTone> = {
  active: 'success',
  invited: 'info',
  suspended: 'danger',
  no_role: 'warning',
};

export const FILTER_LABELS: Record<AdministratorFilter, string> = {
  all: 'All',
  ...STATUS_LABELS,
};

/** "Super Admin", "Moderator, Feed Moderator" or "No role". */
export const roleNames = (row: Pick<AdministratorRow, 'roles'>) =>
  row.roles.length > 0 ? row.roles.map((role) => role.name).join(', ') : 'No role';

/** "Never", or when they last signed in. */
export const lastSignIn = (row: Pick<AdministratorRow, 'lastSignInAt'>) =>
  row.lastSignInAt ? formatAgo(row.lastSignInAt) : 'Never';

/** "Expires in 2 days" or "Expired 6 hours ago". */
export function inviteLine(invite: NonNullable<AdministratorRow['invite']>): string {
  const when = formatDistanceToNowStrict(new Date(invite.expiresAt));
  return invite.expired ? `Expired ${when} ago` : `Expires in ${when}`;
}

/** "Showing 1–20 of 46 administrators" (or "Showing 3 of 3 …" on one page). */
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
