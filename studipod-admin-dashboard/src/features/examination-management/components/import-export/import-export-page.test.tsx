import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as CatalogueApiModule from '../../api';
import type * as ImportsModule from '../../api/imports';
import type { ImportRecord, ImportsApi, SkippedRow } from '../../api/imports';
import type * as CsvModule from '../../lib/csv';
import {
  COUNTRIES,
  createApiMock,
  EXAMS,
  GROUPS,
  LANGUAGES,
  PROFESSIONS,
  renderWithQueries,
  signInWith,
} from '@tests/support/examination-management/test-utils';
import { ImportExportPage } from './import-export-page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const api = createApiMock();
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof CatalogueApiModule>()),
  loadCatalogueApi: () => Promise.resolve(api),
}));

const imports = {
  listImports: vi.fn<ImportsApi['listImports']>(),
  runImport: vi.fn<ImportsApi['runImport']>(),
  listSkipped: vi.fn<ImportsApi['listSkipped']>(),
  downloadSkipped: vi.fn<ImportsApi['downloadSkipped']>(),
};
vi.mock('../../api/imports', async (importOriginal) => ({
  ...(await importOriginal<typeof ImportsModule>()),
  loadImportsApi: () => Promise.resolve(imports),
}));

const downloadCsv = vi.fn();
vi.mock('../../lib/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof CsvModule>()),
  downloadCsv: (...args: unknown[]) => downloadCsv(...args) as unknown,
}));

const RECORD: ImportRecord = {
  id: 'imp_1',
  fileName: 'exams-nigeria-dec.csv',
  list: 'exams',
  importedAt: '2026-12-02T10:14:00Z',
  by: { name: 'Daniel Ubani' },
  added: 12,
  updated: 3,
  columns: ['name', 'country_code', 'live'],
  skippedCount: 1,
};

const skippedRow = (row: number, item: string): SkippedRow => ({
  row,
  values: [item, 'ZZ', 'yes'],
  note: 'Unknown country code ZZ',
  display: { item, detail: 'ZZ', flag: 'Yes' },
});

/** Answers listSkipped from `total` skipped rows named "Bad 0", "Bad 1", … */
const serveSkipped = (total: number) =>
  imports.listSkipped.mockImplementation(async (_id, page, pageSize) => {
    const from = (page - 1) * pageSize;
    const items = Array.from({ length: Math.max(0, Math.min(pageSize, total - from)) }, (_, i) =>
      skippedRow(from + i + 2, `Bad ${from + i}`),
    );
    return { items, total, page, pageSize };
  });

async function openDetails() {
  await screen.findByRole('table');
  fireEvent.click(screen.getAllByRole('button', { name: 'Actions for exams-nigeria-dec.csv' })[0]!);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'View details' }));
  return screen.findByRole('dialog', { name: 'exams-nigeria-dec.csv' });
}

function chooseFile(name: string, text: string, size?: number) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('No file input');
  const file = new File([text], name, { type: 'text/csv' });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  fireEvent.change(input, { target: { files: [file] } });
}

/** An exams file with `rows` new exams. */
const examsFile = (rows: number) =>
  `name,country_code,live\n${Array.from({ length: rows }, (_, i) => `Exam ${i},GB,yes`).join('\n')}\n`;

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  imports.listImports.mockReset().mockResolvedValue([RECORD]);
  imports.runImport.mockReset();
  imports.listSkipped.mockReset();
  serveSkipped(1);
  imports.downloadSkipped.mockReset().mockResolvedValue('row,name,why_skipped\r\n');
  downloadCsv.mockReset();
  api.listExams.mockResolvedValue(EXAMS);
  api.listCountries.mockResolvedValue(COUNTRIES);
  api.listProfessions.mockResolvedValue(PROFESSIONS);
  api.listGroups.mockResolvedValue(GROUPS);
  api.listLanguages.mockResolvedValue(LANGUAGES);
  signInWith(['exams.view', 'exams.manage', 'exams.import']);
});

describe('ImportExportPage', () => {
  it('lists recent imports with their result and status', async () => {
    renderWithQueries(<ImportExportPage />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('exams-nigeria-dec.csv')).toBeInTheDocument();
    expect(within(table).getByText('12 added · 3 updated')).toBeInTheDocument();
    expect(within(table).getByText('1 row skipped')).toBeInTheDocument();
    expect(within(table).getByText('Partly imported')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 1 import')).toBeInTheDocument();
  });

  it('explains an empty history', async () => {
    imports.listImports.mockResolvedValue([]);
    renderWithQueries(<ImportExportPage />);
    expect(await screen.findByText('No imports yet')).toBeInTheDocument();
  });

  it('offers export only without exams.import', async () => {
    signInWith(['exams.view']);
    renderWithQueries(<ImportExportPage />);
    expect(await screen.findByText('You can export, but not import')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose file' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeInTheDocument();
  });

  it('counts what an export will download', async () => {
    renderWithQueries(<ImportExportPage />);
    expect(
      await screen.findByText(`${EXAMS.length} exams will be exported`, { exact: false }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Hidden only' }));
    const hidden = EXAMS.filter((exam) => exam.status === 'hidden').length;
    expect(
      screen.getByText(`${hidden} ${hidden === 1 ? 'exam' : 'exams'} will be exported.`),
    ).toBeInTheDocument();
  });

  it('rejects a file whose columns don’t match the template', async () => {
    renderWithQueries(<ImportExportPage />);
    await screen.findByRole('button', { name: 'Choose file' });
    chooseFile('exams-us.csv', 'name,live\nUSMLE Step 3,yes\n');
    expect(await screen.findByText('exams-us.csv can’t be imported')).toBeInTheDocument();
    expect(screen.getByText(/Missing: country_code\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose another file' })).toBeInTheDocument();
  });

  it('checks a file, then imports the rows that change something', async () => {
    imports.runImport.mockImplementation(async (input) => ({
      ...RECORD,
      added: input.changes.length,
      updated: 0,
      skippedCount: input.skipped.length,
    }));
    renderWithQueries(<ImportExportPage />);
    await screen.findByRole('table');
    chooseFile('exams-new.csv', 'name,country_code,live\nMRCEM Primary,GB,yes\nPLAB 3,ZZ,yes\n');

    const dialog = await screen.findByRole('dialog', { name: 'Check before importing' });
    const rows = within(dialog).getByRole('table');
    expect(within(rows).getByText('MRCEM Primary')).toBeInTheDocument();
    expect(within(rows).getByText('Unknown country code ZZ')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import 1 row' }));

    await waitFor(() => expect(imports.runImport).toHaveBeenCalledTimes(1));
    expect(imports.runImport.mock.calls[0]?.[0]).toMatchObject({
      list: 'exams',
      fileName: 'exams-new.csv',
      changes: [{ list: 'exams', name: 'MRCEM Primary', countryCode: 'GB', live: true }],
      // An older file without the directory columns: they go in template order, empty.
      rows: [
        { row: 2, values: ['MRCEM Primary', 'GB', '', '', '', '', '', '', 'yes'] },
        { row: 3, values: ['PLAB 3', 'ZZ', '', '', '', '', '', '', 'yes'] },
      ],
      by: { name: 'Daniel Ubani' },
    });
  });

  it('shows the details of a past import from its menu', async () => {
    renderWithQueries(<ImportExportPage />);
    const dialog = await openDetails();
    expect(within(dialog).getByText(/Imported into Exams by Daniel Ubani/)).toBeInTheDocument();
    expect(await within(dialog).findByRole('table')).toBeInTheDocument();
    expect(within(within(dialog).getByRole('table')).getByText('Bad 0')).toBeInTheDocument();
    expect(imports.listSkipped).toHaveBeenCalledWith('imp_1', 1, 8);
  });

  it('reads a big import’s skipped rows from the server 8 at a time', async () => {
    imports.listImports.mockResolvedValue([{ ...RECORD, skippedCount: 50_000 }]);
    serveSkipped(50_000);
    renderWithQueries(<ImportExportPage />);
    expect(await screen.findByText('50,000 rows skipped')).toBeInTheDocument();
    const dialog = await openDetails();
    expect(
      within(dialog).getByRole('status', { name: 'Loading skipped rows' }),
    ).toBeInTheDocument();
    expect(
      await within(dialog).findByText('Showing 1–8 of 50,000 skipped rows'),
    ).toBeInTheDocument();
    expect(within(within(dialog).getByRole('table')).getByText('Bad 7')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next page' }));
    expect(
      await within(dialog).findByText('Showing 9–16 of 50,000 skipped rows'),
    ).toBeInTheDocument();
    expect(within(within(dialog).getByRole('table')).getByText('Bad 8')).toBeInTheDocument();
    expect(imports.listSkipped).toHaveBeenLastCalledWith('imp_1', 2, 8);
  });

  it('offers to try again when the skipped rows can’t be loaded', async () => {
    imports.listSkipped.mockRejectedValueOnce(new Error('offline'));
    renderWithQueries(<ImportExportPage />);
    const dialog = await openDetails();
    expect(
      await within(dialog).findByText('We couldn’t load the skipped rows', undefined, {}),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(within(await within(dialog).findByRole('table')).getByText('Bad 0')).toBeInTheDocument();
  });

  it('downloads a past import’s skipped rows as the file the server sends', async () => {
    renderWithQueries(<ImportExportPage />);
    const dialog = await openDetails();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download skipped rows' }));
    await waitFor(() =>
      expect(downloadCsv).toHaveBeenCalledWith(
        'exams-nigeria-dec-skipped.csv',
        'row,name,why_skipped\r\n',
      ),
    );
    expect(imports.downloadSkipped).toHaveBeenCalledWith('imp_1');
  });

  it('states the limits and refuses a file over 25 MB', async () => {
    renderWithQueries(<ImportExportPage />);
    await screen.findByRole('button', { name: 'Choose file' });
    expect(screen.getByText('CSV, UTF-8 · up to 50,000 rows · 25 MB')).toBeInTheDocument();
    chooseFile('huge.csv', 'name,country_code,live\n', 25 * 1024 * 1024 + 1);
    expect(await screen.findByText('huge.csv can’t be imported')).toBeInTheDocument();
    expect(
      screen.getByText(
        'It’s larger than 25 MB. Split it into smaller files and import them one at a time.',
      ),
    ).toBeInTheDocument();
  });

  it('checks a file of 50,000 rows a page at a time and refuses 50,001', async () => {
    renderWithQueries(<ImportExportPage />);
    await screen.findByRole('table');
    chooseFile('too-many.csv', examsFile(50_001));
    expect(
      await screen.findByText(
        'It has 50,001 rows; the limit is 50,000. Split it into smaller files.',
        undefined,
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();

    chooseFile('full.csv', examsFile(50_000));
    const dialog = await screen.findByRole(
      'dialog',
      { name: 'Check before importing' },
      { timeout: 10_000 },
    );
    expect(within(dialog).getByRole('button', { name: 'Import 50,000 rows' })).toBeInTheDocument();
    expect(within(dialog).getByText('Showing 1–8 of 50,000 rows')).toBeInTheDocument();
    const rows = within(dialog).getByRole('table');
    expect(within(rows).getByText('Exam 0')).toBeInTheDocument();
    expect(within(rows).queryByText('Exam 8')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next page' }));
    expect(within(dialog).getByText('Showing 9–16 of 50,000 rows')).toBeInTheDocument();
    expect(within(within(dialog).getByRole('table')).getByText('Exam 8')).toBeInTheDocument();
  }, 30_000);
});
