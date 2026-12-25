import type { CheckedRow, ImportListKey, RowChange } from '../lib/import-lists';

/** One skipped row of an import, with why it was skipped. */
export type SkippedRow = Pick<CheckedRow, 'row' | 'values' | 'note' | 'display'>;

/** One page of an import's skipped rows, and how many there are in all. */
export type SkippedPage = {
  items: ReadonlyArray<SkippedRow>;
  total: number;
  page: number;
  pageSize: number;
};

/**
 * One finished import, as Recent imports lists it: the counts only. Its skipped rows are
 * read a page at a time (`listSkipped`), so a history of big files stays quick to load.
 */
export type ImportRecord = {
  id: string;
  fileName: string;
  list: ImportListKey;
  importedAt: string;
  by: { id?: string | null; name: string };
  added: number;
  updated: number;
  /** Rows already in the list as they are (from the server; may be left out). */
  unchanged?: number;
  /** Template columns, in the order of each skipped row's values. */
  columns: ReadonlyArray<string>;
  /** How many rows were skipped. */
  skippedCount: number;
};

export type RunImportInput = {
  list: ImportListKey;
  fileName: string;
  columns: ReadonlyArray<string>;
  changes: ReadonlyArray<RowChange>;
  /** Every row of the file in template column order; the server checks them again. */
  rows: ReadonlyArray<{ row: number; values: ReadonlyArray<string> }>;
  /** The rows the check skipped, kept with the import record. */
  skipped: ReadonlyArray<SkippedRow>;
  by: { name: string };
  /** Called after each row with how many are done. */
  onProgress?: (done: number) => void;
};

/** Where imports are saved and listed (the API). */
export interface ImportsApi {
  listImports(): Promise<ImportRecord[]>;
  runImport(input: RunImportInput): Promise<ImportRecord>;
  /** One page of an import's skipped rows, in file order. */
  listSkipped(id: string, page: number, pageSize: number): Promise<SkippedPage>;
  /** Every skipped row of an import as CSV text, ready to save. */
  downloadSkipped(id: string): Promise<string>;
}

let importsApiPromise: Promise<ImportsApi> | null = null;

async function createImportsApi(): Promise<ImportsApi> {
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
