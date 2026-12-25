import { ApiError } from '@/services/http/api-error';

import {
  AUDIT_ERROR_CODES as CODES,
  AUDIT_LIMITS,
  type AuditApi,
  type AuditDetail,
  type AuditFilters,
  type AuditRow,
} from '@/features/audit-management/api/contract';
import {
  AREA_LABELS,
  AUDIT_ADMINISTRATORS,
  TARGET_LABELS,
  seedAuditEvents,
} from '@tests/fixtures/audit-management/mock-audit-data';

/**
 * Test-only audit log API. Data lives in memory for the
 * page load and follows the backend's rules: newest first, 20 a page, days in UTC, at most
 * 10,000 rows in an export, and every export is itself written to the log.
 */
const DEFAULT_LATENCY_MS = 400;

const CSV_HEADER = [
  'Time (UTC)',
  'Administrator',
  'Administrator email',
  'Action',
  'Summary',
  'Area',
  'Outcome',
  'Target',
  'Email entered',
  'IP address',
  'Location',
  'Device',
];

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const csvLine = (cells: ReadonlyArray<string>) => `${cells.map(csvCell).join(',')}\r\n`;

function rowOf(event: AuditDetail): AuditRow {
  const { userAgent: _userAgent, requestId: _requestId, metadata: _metadata, ...row } = event;
  return row;
}

function validationError(field: string, issue: string): never {
  throw new ApiError({
    status: 400,
    code: CODES.validation,
    message: 'Some fields are missing or invalid.',
    requestId: 'mock_req',
    fieldErrors: [{ field, issue }],
  });
}

function matches(event: AuditDetail, filters: AuditFilters): boolean {
  const term = filters.search.trim().toLowerCase();
  if (term) {
    const haystack = [
      event.email,
      event.action,
      event.summary,
      event.administrator?.fullName,
      event.administrator?.email,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(term)) return false;
  }
  if (filters.administratorId && event.administrator?.id !== filters.administratorId) return false;
  if (filters.area && event.area !== filters.area) return false;
  if (filters.outcome && event.outcome !== filters.outcome) return false;
  const day = event.createdAt.slice(0, 10);
  if (filters.from && day < filters.from) return false;
  if (filters.to && day > filters.to) return false;
  if (filters.targetType) {
    if (event.target?.type !== filters.targetType) return false;
    if (filters.targetId && event.target.id !== filters.targetId) return false;
  }
  return true;
}

function check(filters: AuditFilters): void {
  if (filters.search.trim().length > AUDIT_LIMITS.search) validationError('q', 'tooLong');
  if (filters.from && filters.to && filters.from > filters.to) validationError('to', 'beforeFrom');
}

export function createMockAuditApi({ latencyMs = DEFAULT_LATENCY_MS } = {}): AuditApi {
  const events: AuditDetail[] = seedAuditEvents();
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));

  return {
    async listEvents({ page, ...filters }) {
      await wait();
      check(filters);
      const found = events.filter((event) => matches(event, filters));
      const pageSize = AUDIT_LIMITS.pageSize;
      const start = (page - 1) * pageSize;
      return {
        items: found.slice(start, start + pageSize).map(rowOf),
        total: found.length,
        page,
        pageSize,
      };
    },

    async getFilterOptions() {
      await wait();
      return {
        areas: Object.entries(AREA_LABELS).map(([key, label]) => ({ key, label })),
        targetTypes: Object.entries(TARGET_LABELS).map(([key, label]) => ({ key, label })),
        administrators: Object.values(AUDIT_ADMINISTRATORS)
          .map(({ id, fullName, initials, photoUrl }) => ({ id, fullName, initials, photoUrl }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      };
    },

    async getEvent(id) {
      await wait();
      const event = events.find((item) => item.id === id);
      if (!event) {
        throw new ApiError({
          status: 404,
          code: CODES.notFound,
          message: 'We couldn’t find this event.',
          requestId: 'mock_req',
        });
      }
      return event;
    },

    async exportCsv(filters) {
      await wait();
      check(filters);
      const matched = events.filter((event) => matches(event, filters));
      const found = matched.slice(0, AUDIT_LIMITS.exportRows);
      const me = AUDIT_ADMINISTRATORS.daniel;
      events.unshift({
        ...(events[0] as AuditDetail),
        id: `0193c3d4-${Date.now().toString(16)}-7000-8000-0000000000ff`,
        createdAt: new Date().toISOString(),
        action: 'admin.audit.exported',
        area: 'audit',
        areaLabel: AREA_LABELS.audit ?? 'Audit log',
        summary: 'Exported the audit log',
        outcome: 'success',
        administrator: me,
        email: me.email,
        target: null,
        metadata: { rows: found.length },
      });
      const csv =
        csvLine(CSV_HEADER) +
        found
          .map((event) =>
            csvLine([
              event.createdAt.replace('T', ' ').slice(0, 19),
              event.administrator?.fullName ?? '',
              event.administrator?.email ?? '',
              event.action,
              event.summary,
              event.areaLabel,
              event.outcome === 'success' ? 'Success' : 'Failed',
              event.target?.label ?? '',
              event.email ?? '',
              event.ipAddress ?? '',
              event.location ?? '',
              event.device ?? '',
            ]),
          )
          .join('');
      return {
        csv,
        fileName: 'audit-log.csv',
        totalRows: matched.length,
        truncated: matched.length > found.length,
      };
    },
  };
}
