import { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import { IMPORT_LISTS } from '../lib/import-lists';
import type { ImportRecord, ImportsApi } from './imports';

/** CSV imports on studipod-backend (`/api/v1/admin/catalogue/imports`). */
export const IMPORT_ENDPOINTS = { imports: 'admin/catalogue/imports' } as const;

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
  skipped: z.array(skippedRowSchema),
}) satisfies z.ZodType<ImportRecord>;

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
        // A full file of 1,000 rows can take longer than ordinary requests.
        timeoutMs: 60_000,
      });
      onProgress?.(record.added + record.updated);
      return record;
    },
  };
}
