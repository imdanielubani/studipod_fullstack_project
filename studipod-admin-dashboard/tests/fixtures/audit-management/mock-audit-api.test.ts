import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import { NO_AUDIT_FILTERS } from '@/features/audit-management/api/contract';
import { createMockAuditApi } from '@tests/fixtures/audit-management/mock-audit-api';
import { AUDIT_ADMINISTRATORS } from '@tests/fixtures/audit-management/mock-audit-data';

const all = { ...NO_AUDIT_FILTERS, page: 1 };

describe('createMockAuditApi', () => {
  it('pages 20 events, newest first', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const first = await api.listEvents(all);
    expect(first.items).toHaveLength(20);
    expect(first.total).toBeGreaterThan(20);
    const times = first.items.map((row) => row.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    expect('metadata' in (first.items[0] ?? {})).toBe(false);
  });

  it('filters by administrator, area, outcome and target', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const amaka = await api.listEvents({ ...all, administratorId: AUDIT_ADMINISTRATORS.amaka.id });
    expect(amaka.items.every((row) => row.administrator?.fullName === 'Amaka Okafor')).toBe(true);
    const failed = await api.listEvents({ ...all, outcome: 'failure' });
    expect(failed.items.length).toBeGreaterThan(0);
    expect(failed.items.every((row) => row.outcome === 'failure')).toBe(true);
    const groups = await api.listEvents({ ...all, area: 'groups', targetType: 'group' });
    expect(groups.items.every((row) => row.target?.type === 'group')).toBe(true);
  });

  it('searches names, emails and actions', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const found = await api.listEvents({ ...all, search: 'gmail.com' });
    expect(found.items.length).toBeGreaterThan(0);
    expect(found.items.every((row) => row.administrator === null)).toBe(true);
  });

  it('refuses dates that run backwards', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const error = await api
      .listEvents({ ...all, from: '2026-12-10', to: '2026-12-01' })
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('VALIDATION_FAILED');
  });

  it('returns an event with its details, and 404 for an unknown one', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const { items } = await api.listEvents({ ...all, area: 'users' });
    const event = await api.getEvent(items[0]?.id ?? '');
    expect(event.metadata).not.toBeNull();
    const missing = await api.getEvent('nope').catch((caught: unknown) => caught);
    expect(isApiError(missing) && missing.status).toBe(404);
  });

  it('exports the filtered log as CSV and records the export', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const file = await api.exportCsv({ ...NO_AUDIT_FILTERS, outcome: 'failure' });
    const lines = file.csv.trim().split('\r\n');
    expect(file).toMatchObject({ fileName: 'audit-log.csv', truncated: false });
    expect(file.totalRows).toBe(lines.length - 1);
    expect(lines[0]).toContain('Time (UTC),Administrator');
    expect(lines.slice(1).every((line) => line.includes('Failed'))).toBe(true);
    const audit = await api.listEvents({ ...all, area: 'audit' });
    expect(audit.items[0]?.summary).toBe('Exported the audit log');
  });

  it('uses full names and no long dashes', async () => {
    const api = createMockAuditApi({ latencyMs: 0 });
    const options = await api.getFilterOptions();
    expect(options.administrators.every((admin) => admin.fullName.includes(' '))).toBe(true);
    const { items } = await api.listEvents(all);
    expect(JSON.stringify(items)).not.toContain('—');
  });
});
