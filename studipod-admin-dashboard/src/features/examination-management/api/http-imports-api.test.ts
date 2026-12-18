import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  createHttpImportsApi,
  importRecordSchema,
  SKIPPED_DOWNLOAD_TIMEOUT_MS,
  skippedPageSchema,
} from './http-imports-api';

const RECORD = {
  id: '0b8c1f9e-2f0f-4c1e-9d55-6a2f4d1e9a10',
  fileName: 'exams-nigeria-dec.csv',
  list: 'exams',
  importedAt: '2026-12-02T10:14:00.000Z',
  by: { id: '5a7e3c1d-9b2f-4f7a-8c1e-2d3f4a5b6c7d', name: 'Daniel Ubani' },
  added: 12,
  updated: 3,
  unchanged: 1,
  columns: ['name', 'country_code', 'live'],
  skippedCount: 1,
};

const PAGE = {
  items: [
    {
      row: 6,
      values: ['PLAB 3', 'ZZ', 'yes'],
      note: 'Unknown country code ZZ',
      display: { item: 'PLAB 3', detail: 'ZZ', flag: 'Yes' },
    },
  ],
  total: 1,
  page: 1,
  pageSize: 8,
};

function fakeClient(response: unknown = RECORD) {
  const request = vi.fn().mockResolvedValue(response);
  const requestText = vi.fn().mockResolvedValue('row,name,why_skipped\r\n');
  return {
    api: createHttpImportsApi({ request, requestText } as unknown as HttpClient),
    request,
    requestText,
  };
}

describe('createHttpImportsApi', () => {
  it('lists recent imports with the access token', async () => {
    const { api, request } = fakeClient([RECORD]);
    await api.listImports();
    const [path, options] = request.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe('admin/catalogue/imports');
    expect(options.method).toBeUndefined();
    expect(options.authenticated).toBe(true);
  });

  it('sends every row of the file for the server to check, and reports progress', async () => {
    const { api, request } = fakeClient();
    const onProgress = vi.fn();
    const record = await api.runImport({
      list: 'exams',
      fileName: 'exams-nigeria-dec.csv',
      columns: ['name', 'country_code', 'live'],
      changes: [],
      rows: [
        { row: 2, values: ['MRCEM Primary', 'GB', 'yes'] },
        { row: 6, values: ['PLAB 3', 'ZZ', 'yes'] },
      ],
      skipped: [],
      by: { name: 'Daniel Ubani' },
      onProgress,
    });
    const [path, options] = request.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe('admin/catalogue/imports');
    expect(options.method).toBe('POST');
    expect(options.body).toEqual({
      list: 'exams',
      fileName: 'exams-nigeria-dec.csv',
      rows: [
        { row: 2, values: ['MRCEM Primary', 'GB', 'yes'] },
        { row: 6, values: ['PLAB 3', 'ZZ', 'yes'] },
      ],
    });
    expect(record.added).toBe(12);
    expect(onProgress).toHaveBeenCalledWith(15);
  });

  it('reads one page of an import’s skipped rows', async () => {
    const { api, request } = fakeClient(PAGE);
    expect(await api.listSkipped('imp 1', 3, 8)).toEqual(PAGE);
    const [path, options] = request.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe('admin/catalogue/imports/imp%201/skipped?page=3&pageSize=8');
    expect(options.authenticated).toBe(true);
    expect(options.schema).toBe(skippedPageSchema);
  });

  it('downloads every skipped row as CSV text from the server', async () => {
    const { api, requestText } = fakeClient();
    expect(await api.downloadSkipped('imp_1')).toBe('row,name,why_skipped\r\n');
    expect(requestText).toHaveBeenCalledWith('admin/catalogue/imports/imp_1/skipped/export', {
      authenticated: true,
      timeoutMs: SKIPPED_DOWNLOAD_TIMEOUT_MS,
    });
  });

  it('expects the history without skipped rows', () => {
    const { skippedCount: _count, ...withoutCount } = RECORD;
    expect(importRecordSchema.safeParse(withoutCount).success).toBe(false);
    expect(importRecordSchema.parse({ ...RECORD, skipped: [] })).not.toHaveProperty('skipped');
  });

  it('parses an import by an administrator who has since left', () => {
    expect(
      importRecordSchema.parse({ ...RECORD, by: { id: null, name: 'A former administrator' } }).by
        .id,
    ).toBeNull();
  });

  it('rejects a list it does not know', () => {
    expect(importRecordSchema.safeParse({ ...RECORD, list: 'regions' }).success).toBe(false);
  });
});
