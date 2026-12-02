import type { CheckedRow, ImportListKey, RowChange } from '../lib/import-lists';

/** One finished import, as Recent imports lists it. */
export type ImportRecord = {
  id: string;
  fileName: string;
  list: ImportListKey;
  importedAt: string;
  by: { name: string };
  added: number;
  updated: number;
  /** Template columns, for downloading the skipped rows. */
  columns: ReadonlyArray<string>;
  skipped: ReadonlyArray<Pick<CheckedRow, 'row' | 'values' | 'note' | 'display'>>;
};

export type RunImportInput = {
  list: ImportListKey;
  fileName: string;
  columns: ReadonlyArray<string>;
  changes: ReadonlyArray<RowChange>;
  skipped: ImportRecord['skipped'];
  by: { name: string };
  /** Called after each row with how many are done. */
  onProgress?: (done: number) => void;
};

/**
 * Where imports are saved and listed. There is no backend for imports yet:
 * development uses the in-browser mock, and other builds use the
 * unconnected service below.
 */
export interface ImportsApi {
  listImports(): Promise<ImportRecord[]>;
  runImport(input: RunImportInput): Promise<ImportRecord>;
}

/** Thrown when an import is started where no import service is connected. */
export class ImportsUnavailableError extends Error {
  constructor() {
    super('Importing isn’t connected yet.');
    this.name = 'ImportsUnavailableError';
  }
}

/** No import service: no history, and importing says so instead of failing silently. */
const unconnectedImportsApi: ImportsApi = {
  listImports: async () => [],
  runImport: async () => {
    throw new ImportsUnavailableError();
  },
};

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
  return unconnectedImportsApi;
}

/** The imports service for this environment (created once per page load). */
export function loadImportsApi(): Promise<ImportsApi> {
  importsApiPromise ??= createImportsApi().catch((error: unknown) => {
    importsApiPromise = null;
    throw error;
  });
  return importsApiPromise;
}
