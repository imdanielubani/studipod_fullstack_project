import { z } from 'zod';

/**
 * Admin & Security › Audit log. Implemented in studipod-backend under
 * /api/v1/admin/audit-logs. Every call needs audit.view. The log is append-only:
 * nothing here changes it. Secrets in an event's details (codes, tokens,
 * passwords) are replaced by "[hidden]" before they leave the API.
 */
const enc = encodeURIComponent;

/** Areas of the console an event belongs to (the Area filter). */
export const AUDIT_AREAS = [
  'auth',
  'account',
  'team',
  'users',
  'catalogue',
  'matching',
  'bookings',
  'groups',
  'moderation',
  'feed',
  'resources',
  'billing',
  'notifications',
  'emails',
  'legal',
  'support',
  'audit',
  'other',
] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

export const AUDIT_OUTCOMES = ['success', 'failure'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/** What an event can point at (the target filter, reached from other pages). */
export const AUDIT_TARGET_TYPES = [
  'user',
  'group',
  'case',
  'administrator',
  'role',
  'session',
  'ticket',
  'announcement',
  'legal_document',
  'help_article',
  'resource',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** Limits the backend applies. */
export const AUDIT_LIMITS = {
  search: 100,
  pageSize: 20,
  maxPage: 500,
  /** Rows in one CSV export. */
  exportRows: 10_000,
} as const;

export const AUDIT_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_FAILED',
  forbidden: 'FORBIDDEN',
} as const;

/** The filters, without the page. The same set drives the CSV export. */
export type AuditFilters = {
  search: string;
  administratorId: string | null;
  area: AuditArea | null;
  outcome: AuditOutcome | null;
  /** YYYY-MM-DD, inclusive, UTC days. */
  from: string | null;
  to: string | null;
  targetType: AuditTargetType | null;
  targetId: string | null;
};

export type AuditListQuery = AuditFilters & { page: number };

export const NO_AUDIT_FILTERS: AuditFilters = {
  search: '',
  administratorId: null,
  area: null,
  outcome: null,
  from: null,
  to: null,
  targetType: null,
  targetId: null,
};

/** The filters as API query parameters (only the ones that are on). */
export function auditFilterParams(filters: AuditFilters): URLSearchParams {
  const params = new URLSearchParams();
  const term = filters.search.trim();
  if (term) params.set('q', term);
  if (filters.administratorId) params.set('administratorId', filters.administratorId);
  if (filters.area) params.set('area', filters.area);
  if (filters.outcome) params.set('outcome', filters.outcome);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  // A target id means nothing without its type.
  if (filters.targetType) {
    params.set('targetType', filters.targetType);
    if (filters.targetId) params.set('targetId', filters.targetId);
  }
  return params;
}

function withQuery(path: string, params: URLSearchParams): string {
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export const AUDIT_ENDPOINTS = {
  list: ({ page, ...filters }: AuditListQuery) => {
    const params = auditFilterParams(filters);
    if (page > 1) params.set('page', String(page));
    return withQuery('admin/audit-logs', params);
  },
  filters: () => 'admin/audit-logs/filters',
  event: (id: string) => `admin/audit-logs/${enc(id)}`,
  export: (filters: AuditFilters) =>
    withQuery('admin/audit-logs/export', auditFilterParams(filters)),
} as const;

const iso = z.string();
const count = z.number().int().min(0);

export const auditAdministratorSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  initials: z.string(),
  email: z.string(),
  photoUrl: z.string().nullable(),
});
export type AuditAdministrator = z.infer<typeof auditAdministratorSchema>;

export const auditTargetSchema = z.object({
  /** One of AUDIT_TARGET_TYPES; kept open so new kinds still show. */
  type: z.string(),
  id: z.string(),
  label: z.string(),
  /** A console path (for example /users/<id>), or null when there is no page for it. */
  href: z.string().nullable(),
});
export type AuditTarget = z.infer<typeof auditTargetSchema>;

export const auditRowSchema = z.object({
  id: z.string(),
  createdAt: iso,
  /** "admin.users.blocked". */
  action: z.string(),
  /** One of AUDIT_AREAS; kept open so new areas still show. */
  area: z.string(),
  areaLabel: z.string(),
  /** The event in plain words ("Blocked usr_2f81c0aa"). */
  summary: z.string(),
  outcome: z.enum(AUDIT_OUTCOMES),
  administrator: auditAdministratorSchema.nullable(),
  /** The address typed on a form (sign-in attempts); may differ from the administrator. */
  email: z.string().nullable(),
  target: auditTargetSchema.nullable(),
  ipAddress: z.string().nullable(),
  location: z.string().nullable(),
  /** "Chrome on Windows". */
  device: z.string().nullable(),
});
export type AuditRow = z.infer<typeof auditRowSchema>;

export const auditPageSchema = z.object({
  items: z.array(auditRowSchema),
  total: count,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

export const auditDetailSchema = auditRowSchema.extend({
  userAgent: z.string().nullable(),
  requestId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
});
export type AuditDetail = z.infer<typeof auditDetailSchema>;

const optionSchema = z.object({ key: z.string(), label: z.string() });

export const auditFilterOptionsSchema = z.object({
  areas: z.array(optionSchema),
  targetTypes: z.array(optionSchema),
  /** Everyone who appears in the log, A to Z. */
  administrators: z.array(
    auditAdministratorSchema.pick({ id: true, fullName: true, initials: true, photoUrl: true }),
  ),
});
export type AuditFilterOptions = z.infer<typeof auditFilterOptionsSchema>;

/** A CSV export: the file, its name and whether rows were left out. */
export type AuditExport = {
  csv: string;
  /** From the server's Content-Disposition; null when it sent none. */
  fileName: string | null;
  /** How many events matched the filters (X-Total-Rows); null when unknown. */
  totalRows: number | null;
  /** True when more events matched than one file holds (X-Truncated). */
  truncated: boolean;
};

export interface AuditApi {
  listEvents(query: AuditListQuery): Promise<AuditPage>;
  getFilterOptions(): Promise<AuditFilterOptions>;
  getEvent(id: string): Promise<AuditDetail>;
  /** CSV text of the filtered log, newest first, at most 10,000 rows. Audited. */
  exportCsv(filters: AuditFilters): Promise<AuditExport>;
}
