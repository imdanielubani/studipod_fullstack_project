import { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import { IMPORT_LISTS } from '../lib/import-lists';
import type { ImportRecord, ImportsApi, SkippedPage } from './imports';

/**
 * A full file (50,000 rows, up to 25 MB) has to upload and then be saved in one
 * transaction, which the server allows up to two minutes. This waits a minute longer so a
 * slow connection still sees the server's answer.
 */
export const IMPORT_REQUEST_TIMEOUT_MS = 180_000;

/** CSV imports on studipod-backend (`/api/v1/admin/catalogue/imports`). */
export const IMPORT_ENDPOINTS = {
  imports: 'admin/catalogue/imports',
  skipped: (id: string, page: number, pageSize: number) =>
    `admin/catalogue/imports/${encodeURIComponent(id)}/skipped?page=${page}&pageSize=${pageSize}`,
  skippedExport: (id: string) => `admin/catalogue/imports/${encodeURIComponent(id)}/skipped/export`,
} as const;

/**
 * Downloading 50,000 skipped rows is a few MB streamed by the server; this allows a slow
 * connection the time it needs.
 */
export const SKIPPED_DOWNLOAD_TIMEOUT_MS = 120_000;

const skippedRowSchema = z.object({
  row: z.number().int(),
  values: z.array(z.string()),
  note: z.string(),
  display: z.object({ item: z.string(), detail: z.string(), flag: z.string() }),
});

export const importRecordSchema = z.object({
  id: z.string().min(1),
  fileName: z.string(),
  list: z.enum(IMPORT_LISTS),
  importedAt: z.iso.datetime({ offset: true }),
  by: z.object({ id: z.string().nullable(), name: z.string() }),
  added: z.number().int().min(0),
  updated: z.number().int().min(0),
  unchanged: z.number().int().min(0),
  columns: z.array(z.string()),
  skippedCount: z.number().int().min(0),
}) satisfies z.ZodType<ImportRecord>;

export const skippedPageSchema = z.object({
  items: z.array(skippedRowSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
}) satisfies z.ZodType<SkippedPage>;

/**
 * ImportsApi backed by the API. The server checks every row again and saves all the
 * changes together, so the counts it returns are what actually changed.
 */
export function createHttpImportsApi(http: HttpClient): ImportsApi {
  return {
    listImports: () =>
      http.request(IMPORT_ENDPOINTS.imports, {
        authenticated: true,
        schema: z.array(importRecordSchema),
      }),
    runImport: async ({ list, fileName, rows, onProgress }) => {
      const record = await http.request(IMPORT_ENDPOINTS.imports, {
        method: 'POST',
        authenticated: true,
        body: {
          list,
          fileName,
          rows: rows.map(({ row, values }) => ({ row, values: [...values] })),
        },
        schema: importRecordSchema,
        timeoutMs: IMPORT_REQUEST_TIMEOUT_MS,
      });
      onProgress?.(record.added + record.updated);
      return record;
    },
    listSkipped: (id, page, pageSize) =>
      http.request(IMPORT_ENDPOINTS.skipped(id, page, pageSize), {
        authenticated: true,
        schema: skippedPageSchema,
      }),
    downloadSkipped: (id) =>
      http.requestText(IMPORT_ENDPOINTS.skippedExport(id), {
        authenticated: true,
        timeoutMs: SKIPPED_DOWNLOAD_TIMEOUT_MS,
      }),
  };
}
