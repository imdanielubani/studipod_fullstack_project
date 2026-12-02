import type { CheckedRow, ImportListKey, RowChange } from '../lib/import-lists';

/** One finished import, as Recent imports lists it. */
export type ImportRecord = {
  id: string;
  fileName: string;
  list: ImportListKey;
  importedAt: string;
  by: { id?: string | null; name: string };
  added: number;
  updated: number;
  /** Rows already in the list as they are (from the server; the mock leaves it out). */
  unchanged?: number;
  /** Template columns, for downloading the skipped rows. */
  columns: ReadonlyArray<string>;
  skipped: ReadonlyArray<Pick<CheckedRow, 'row' | 'values' | 'note' | 'display'>>;
};

export type RunImportInput = {
  list: ImportListKey;
  fileName: string;
  columns: ReadonlyArray<string>;
  changes: ReadonlyArray<RowChange>;
  /** Every row of the file in template column order; the server checks them again. */
  rows: ReadonlyArray<{ row: number; values: ReadonlyArray<string> }>;
  skipped: ImportRecord['skipped'];
  by: { name: string };
  /** Called after each row with how many are done. */
  onProgress?: (done: number) => void;
};

/** Where imports are saved and listed: the API, or the in-browser mock in development. */
export interface ImportsApi {
  listImports(): Promise<ImportRecord[]>;
  runImport(input: RunImportInput): Promise<ImportRecord>;
}

let importsApiPromise: Promise<ImportsApi> | null = null;

async function createImportsApi(): Promise<ImportsApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const [{ createMockImportsApi }, { loadCatalogueApi }] = await Promise.all([
      import('./mock-imports-api'),
      import('./index'),
    ]);
    return createMockImportsApi(await loadCatalogueApi());
  }
  const [{ createHttpImportsApi }, { createHttpClient }, { getPublicEnv }] = await Promise.all([
    import('./http-imports-api'),
    import('@/services/http/http-client'),
    import('@/config/env'),
  ]);
  return createHttpImportsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The imports service for this environment (created once per page load). */
export function loadImportsApi(): Promise<ImportsApi> {
  importsApiPromise ??= createImportsApi().catch((error: unknown) => {
    importsApiPromise = null;
    throw error;
  });
  return importsApiPromise;
}
