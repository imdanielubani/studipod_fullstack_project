import { format } from 'date-fns';

import type { BadgeTone } from '@/components/ui/badge';
import { formatCount, formatWhen, plural } from '@/features/moderation-management/lib/format';
import { formatClockAt } from '@/lib/clock';

import {
  AUDIT_AREAS,
  AUDIT_LIMITS,
  AUDIT_OUTCOMES,
  AUDIT_TARGET_TYPES,
  NO_AUDIT_FILTERS,
  auditFilterParams,
  type AuditArea,
  type AuditFilters,
  type AuditOutcome,
  type AuditTargetType,
} from '../api/contract';

export { formatCount, formatWhen, plural };

export const OUTCOME_BADGES: Record<AuditOutcome, { label: string; tone: BadgeTone }> = {
  success: { label: 'Success', tone: 'success' },
  failure: { label: 'Failed', tone: 'danger' },
};

/** Labels used until the filter options load (the API sends its own). */
export const FALLBACK_AREA_LABELS: Record<AuditArea, string> = {
  auth: 'Sign-in',
  account: 'Own account',
  team: 'Administrators and roles',
  users: 'Users',
  catalogue: 'Examinations',
  matching: 'Matching',
  bookings: 'Bookings',
  groups: 'Study groups',
  moderation: 'Moderation',
  feed: 'Feed',
  resources: 'Resource library',
  billing: 'Billing',
  notifications: 'Notifications',
  emails: 'Emails',
  legal: 'Legal documents',
  support: 'Support',
  audit: 'Audit log',
  other: 'Other',
};

export const FALLBACK_TARGET_LABELS: Record<AuditTargetType, string> = {
  user: 'Candidate',
  group: 'Study group',
  case: 'Report',
  administrator: 'Administrator',
  role: 'Role',
  session: 'Study session',
  ticket: 'Support ticket',
  announcement: 'Announcement',
  legal_document: 'Legal document',
  help_article: 'Help article',
  resource: 'Resource',
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isArea = (value: string | null): value is AuditArea =>
  value !== null && (AUDIT_AREAS as ReadonlyArray<string>).includes(value);
const isOutcome = (value: string | null): value is AuditOutcome =>
  value !== null && (AUDIT_OUTCOMES as ReadonlyArray<string>).includes(value);
const isTargetType = (value: string | null): value is AuditTargetType =>
  value !== null && (AUDIT_TARGET_TYPES as ReadonlyArray<string>).includes(value);
const day = (value: string | null) => (value && DAY.test(value) ? value : null);

/** The filters and page in the address bar (unknown values are ignored). */
export function filtersFromParams(params: URLSearchParams): AuditFilters & { page: number } {
  const targetType = params.get('targetType');
  const page = Number.parseInt(params.get('page') ?? '1', 10);
  const validTarget = isTargetType(targetType) ? targetType : null;
  return {
    search: (params.get('q') ?? '').slice(0, AUDIT_LIMITS.search),
    administratorId: params.get('administratorId') || null,
    area: isArea(params.get('area')) ? (params.get('area') as AuditArea) : null,
    outcome: isOutcome(params.get('outcome')) ? (params.get('outcome') as AuditOutcome) : null,
    from: day(params.get('from')),
    to: day(params.get('to')),
    targetType: validTarget,
    targetId: validTarget ? params.get('targetId') || null : null,
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, AUDIT_LIMITS.maxPage) : 1,
  };
}

/** The address-bar query for the filters and page ("" when nothing is on). */
export function paramsFromFilters(filters: AuditFilters, page: number): string {
  const params = auditFilterParams(filters);
  if (page > 1) params.set('page', String(page));
  return params.toString();
}

/** How many filters are on, not counting the search or the outcome tabs. */
export function countFilters(filters: AuditFilters): number {
  return [
    filters.administratorId,
    filters.area,
    filters.from || filters.to,
    filters.targetType,
  ].filter(Boolean).length;
}

export const hasAnyFilter = (filters: AuditFilters) =>
  paramsFromFilters(filters, 1) !== paramsFromFilters(NO_AUDIT_FILTERS, 1);

/** "1 Dec 2026" from "2026-12-01". */
export const formatDayKey = (value: string) => format(new Date(`${value}T00:00:00`), 'd MMM yyyy');

/** "From 1 Dec 2026 to 7 Dec 2026", "From 1 Dec 2026", "Up to 7 Dec 2026". */
export function dateRangeLabel(from: string | null, to: string | null): string | null {
  if (from && to) {
    return from === to ? formatDayKey(from) : `${formatDayKey(from)} to ${formatDayKey(to)}`;
  }
  if (from) return `From ${formatDayKey(from)}`;
  if (to) return `Up to ${formatDayKey(to)}`;
  return null;
}

/** "19 Dec 2026, 9:05 AM" with seconds left out; the drawer shows the exact time. */
export const formatExact = (iso: string) =>
  `${format(new Date(iso), 'EEEE d MMMM yyyy')}, ${formatClockAt(iso)}`;

/** "Showing 1–20 of 46 events". */
export function auditFooter(page: number, pageSize: number, shown: number, total: number): string {
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${plural(total, 'event')}`;
}

/** "targetAdministratorId" → "Target administrator id". */
export function labelOfKey(key: string): string {
  const words = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type DetailValue = { kind: 'text'; text: string } | { kind: 'json'; text: string };

/** A metadata value as one line of text, or as pretty-printed JSON when it is nested. */
export function describeValue(value: unknown): DetailValue {
  if (value === null || value === undefined) return { kind: 'text', text: 'None' };
  if (typeof value === 'boolean') return { kind: 'text', text: value ? 'Yes' : 'No' };
  if (typeof value === 'string' || typeof value === 'number') {
    return { kind: 'text', text: String(value) };
  }
  if (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string' || typeof item === 'number')
  ) {
    return { kind: 'text', text: value.length === 0 ? 'None' : value.join(', ') };
  }
  return { kind: 'json', text: JSON.stringify(value, null, 2) };
}

/** "audit-log-2026-12-19.csv". */
export const exportFileName = (now = new Date()) => `audit-log-${format(now, 'yyyy-MM-dd')}.csv`;
