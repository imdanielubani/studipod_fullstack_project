import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as CatalogueApiModule from '../../api';
import type * as ImportsModule from '../../api/imports';
import type { ImportRecord, ImportsApi } from '../../api/imports';
import {
  COUNTRIES,
  createApiMock,
  EXAMS,
  GROUPS,
  LANGUAGES,
  PROFESSIONS,
  renderWithQueries,
  signInWith,
} from '../../test-utils';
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
};
vi.mock('../../api/imports', async (importOriginal) => ({
  ...(await importOriginal<typeof ImportsModule>()),
  loadImportsApi: () => Promise.resolve(imports),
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
  skipped: [
    {
      row: 6,
      values: ['PLAB 3', 'ZZ', 'yes'],
      note: 'Unknown country code ZZ',
      display: { item: 'PLAB 3', detail: 'ZZ', flag: 'Yes' },
    },
  ],
};

function chooseFile(name: string, text: string) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('No file input');
  const file = new File([text], name, { type: 'text/csv' });
  fireEvent.change(input, { target: { files: [file] } });
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  imports.listImports.mockReset().mockResolvedValue([RECORD]);
  imports.runImport.mockReset();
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
      skipped: input.skipped,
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
    await screen.findByRole('table');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Actions for exams-nigeria-dec.csv' })[0]!,
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'View details' }));
    const dialog = await screen.findByRole('dialog', { name: 'exams-nigeria-dec.csv' });
    expect(within(dialog).getByText(/Imported into Exams by Daniel Ubani/)).toBeInTheDocument();
    expect(within(within(dialog).getByRole('table')).getByText('PLAB 3')).toBeInTheDocument();
  });
});
