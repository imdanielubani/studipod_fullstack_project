import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  AUDIT_ENDPOINTS,
  NO_AUDIT_FILTERS,
  auditDetailSchema,
  auditFilterOptionsSchema,
  auditPageSchema,
} from './contract';
import { createHttpAuditApi } from './http-audit-api';

function client(headers: Record<string, string> = {}) {
  const request = vi.fn().mockResolvedValue({});
  const requestTextDownload = vi
    .fn()
    .mockResolvedValue({ text: 'Time (UTC),Administrator\r\n', headers: new Headers(headers) });
  return {
    http: { request, requestTextDownload } as unknown as HttpClient,
    request,
    requestTextDownload,
  };
}

describe('AUDIT_ENDPOINTS', () => {
  it('builds the list address with only the filters that are on', () => {
    expect(AUDIT_ENDPOINTS.list({ ...NO_AUDIT_FILTERS, page: 1 })).toBe('admin/audit-logs');
    expect(
      AUDIT_ENDPOINTS.list({
        search: '  blocked ',
        administratorId: 'a1',
        area: 'users',
        outcome: 'failure',
        from: '2026-12-01',
        to: '2026-12-07',
        targetType: 'user',
        targetId: 'u 1',
        page: 3,
      }),
    ).toBe(
      'admin/audit-logs?q=blocked&administratorId=a1&area=users&outcome=failure&from=2026-12-01&to=2026-12-07&targetType=user&targetId=u+1&page=3',
    );
  });

  it('drops a target id without its type and encodes event ids', () => {
    expect(AUDIT_ENDPOINTS.list({ ...NO_AUDIT_FILTERS, targetId: 'x', page: 1 })).toBe(
      'admin/audit-logs',
    );
    expect(AUDIT_ENDPOINTS.event('a/b')).toBe('admin/audit-logs/a%2Fb');
  });

  it('exports with the same filters and no page', () => {
    expect(AUDIT_ENDPOINTS.export({ ...NO_AUDIT_FILTERS, area: 'feed' })).toBe(
      'admin/audit-logs/export?area=feed',
    );
    expect(AUDIT_ENDPOINTS.export(NO_AUDIT_FILTERS)).toBe('admin/audit-logs/export');
  });
});

describe('createHttpAuditApi', () => {
  it('reads the list, the filter options and an event with the access token', async () => {
    const { http, request } = client();
    const api = createHttpAuditApi(http);
    await api.listEvents({ ...NO_AUDIT_FILTERS, page: 2 });
    await api.getFilterOptions();
    await api.getEvent('e1');
    expect(request).toHaveBeenNthCalledWith(1, 'admin/audit-logs?page=2', {
      authenticated: true,
      schema: auditPageSchema,
    });
    expect(request).toHaveBeenNthCalledWith(2, 'admin/audit-logs/filters', {
      authenticated: true,
      schema: auditFilterOptionsSchema,
    });
    expect(request).toHaveBeenNthCalledWith(3, 'admin/audit-logs/e1', {
      authenticated: true,
      schema: auditDetailSchema,
    });
  });

  it('downloads the CSV with the server file name and row counts', async () => {
    const { http, requestTextDownload } = client({
      'Content-Disposition': 'attachment; filename="audit-log.csv"',
      'X-Total-Rows': '12500',
      'X-Truncated': 'true',
    });
    const file = await createHttpAuditApi(http).exportCsv({
      ...NO_AUDIT_FILTERS,
      outcome: 'success',
    });
    expect(file).toEqual({
      csv: 'Time (UTC),Administrator\r\n',
      fileName: 'audit-log.csv',
      totalRows: 12500,
      truncated: true,
    });
    expect(requestTextDownload).toHaveBeenCalledWith('admin/audit-logs/export?outcome=success', {
      authenticated: true,
      timeoutMs: 60_000,
    });
  });
});

describe('exportCsv without export headers', () => {
  it('leaves the name and total unknown and the file complete', async () => {
    const { http } = client({ 'X-Total-Rows': 'lots' });
    const file = await createHttpAuditApi(http).exportCsv(NO_AUDIT_FILTERS);
    expect(file).toMatchObject({ fileName: null, totalRows: null, truncated: false });
  });
});

describe('auditDetailSchema', () => {
  it('accepts an event from the API', () => {
    const parsed = auditDetailSchema.parse({
      id: 'e1',
      createdAt: '2026-12-19T10:00:00.000Z',
      action: 'admin.users.blocked',
      area: 'users',
      areaLabel: 'Users',
      summary: 'Blocked usr_2f81c0aa',
      outcome: 'success',
      administrator: {
        id: 'a1',
        fullName: 'Amaka Okafor',
        initials: 'AO',
        email: 'amaka.okafor@studipod.com',
        photoUrl: null,
      },
      email: null,
      target: { type: 'user', id: 'u1', label: 'usr_2f81c0aa', href: '/users/u1' },
      ipAddress: '102.89.34.12',
      location: 'Lagos, NG',
      device: 'Chrome on Windows',
      userAgent: null,
      requestId: 'req_1',
      metadata: { code: '[hidden]' },
    });
    expect(parsed.target?.href).toBe('/users/u1');
  });
});
