import { subDays, subHours } from 'date-fns';

import { toCsv } from '../lib/csv';
import { EXAM_COLUMNS } from '../lib/exam-import-fields';
import { skippedRowsTable, type RowChange } from '../lib/import-lists';
import type { CatalogueApi } from './contract';
import type { ImportRecord, ImportsApi, SkippedRow } from './imports';

/**
 * Development-only imports (NEXT_PUBLIC_AUTH_MOCK=true): rows are applied to
 * the in-browser catalogue mock one by one, and the history lives in memory
 * for the page load. Never part of production bundles.
 */
const ROW_DELAY_MS = 120;
const MOCK_SLOW_ROWS = 20;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const iso = (date: Date) => date.toISOString();

/** An import as the mock keeps it: the summary and, apart, its skipped rows. */
type StoredImport = { record: ImportRecord; skipped: ReadonlyArray<SkippedRow> };

const stored = (
  record: Omit<ImportRecord, 'skippedCount'>,
  skipped: ReadonlyArray<SkippedRow> = [],
): StoredImport => ({ record: { ...record, skippedCount: skipped.length }, skipped });

function seedImports(now: Date): StoredImport[] {
  return [
    stored(
      {
        id: 'imp_4',
        fileName: 'exams-nigeria-dec.csv',
        list: 'exams',
        importedAt: iso(subHours(now, 2)),
        by: { name: 'Daniel Ubani' },
        added: 12,
        updated: 3,
        columns: [...EXAM_COLUMNS],
      },
      [
        {
          row: 6,
          values: ['PLAB 3', 'ZZ', '', '', '', '', '', '', 'yes'],
          note: 'Unknown country code ZZ',
          display: { item: 'PLAB 3', detail: 'ZZ', flag: 'Yes' },
        },
        {
          row: 7,
          values: ['', 'NG', '', '', '', '', '', '', 'yes'],
          note: 'Name is empty',
          display: { item: '(empty)', detail: 'NG', flag: 'Yes' },
        },
      ],
    ),
    stored({
      id: 'imp_3',
      fileName: 'professions-tech.csv',
      list: 'professions',
      importedAt: iso(subDays(now, 4)),
      by: { name: 'Aisha Bello' },
      added: 6,
      updated: 0,
      columns: ['name', 'group', 'popular', 'live'],
    }),
    stored({
      id: 'imp_2',
      fileName: 'languages.csv',
      list: 'languages',
      importedAt: iso(subDays(now, 7)),
      by: { name: 'Daniel Ubani' },
      added: 2,
      updated: 1,
      columns: ['code', 'name', 'live'],
    }),
    stored({
      id: 'imp_1',
      fileName: 'exams-uk.csv',
      list: 'exams',
      importedAt: iso(subDays(now, 20)),
      by: { name: 'Daniel Ubani' },
      added: 14,
      updated: 0,
      columns: [...EXAM_COLUMNS],
    }),
  ];
}

async function applyChange(catalogue: CatalogueApi, change: RowChange): Promise<void> {
  if (change.list === 'exams') {
    const { id, name, countryCode, live } = change;
    const { groupId, organisation, summary, about, covers, usualMonths } = change;
    const details = Object.fromEntries(
      Object.entries({ groupId, organisation, summary, about, covers, usualMonths }).filter(
        ([, value]) => value !== undefined,
      ),
    );
    if (!id) {
      await catalogue.createExam({ ...details, name, countryCode, live: live ?? true });
      return;
    }
    if (Object.keys(details).length > 0) await catalogue.updateExam(id, details);
    if (live !== undefined) await catalogue.setExamLive(id, live);
    return;
  }
  if (change.list === 'professions') {
    const profession = change.id
      ? await catalogue.updateProfession(change.id, {
          groupId: change.groupId,
          popular: change.popular,
        })
      : await catalogue.createProfession({
          name: change.name,
          groupId: change.groupId,
          popular: change.popular,
        });
    if ((profession.status === 'live') !== change.live)
      await catalogue.setProfessionLive(profession.id, change.live);
    return;
  }
  const language = change.exists
    ? await catalogue.renameLanguage(change.code, change.name)
    : await catalogue.createLanguage({ code: change.code, name: change.name });
  if ((language.status === 'live') !== change.live)
    await catalogue.setLanguageLive(change.code, change.live);
}

export function createMockImportsApi(catalogue: CatalogueApi): ImportsApi {
  let imports = seedImports(new Date());
  const find = (id: string) => {
    const found = imports.find((item) => item.record.id === id);
    if (!found) throw new Error('That import isn’t in the history any more.');
    return found;
  };
  return {
    async listImports() {
      await wait(450);
      return imports.map(({ record }) => ({ ...record }));
    },
    async listSkipped(id, page, pageSize) {
      await wait(300);
      const { skipped } = find(id);
      const from = (page - 1) * pageSize;
      return { items: skipped.slice(from, from + pageSize), total: skipped.length, page, pageSize };
    },
    async downloadSkipped(id) {
      await wait(300);
      const { record, skipped } = find(id);
      const table = skippedRowsTable(record.columns, skipped);
      return toCsv(table.header, table.rows);
    },
    async runImport({ list, fileName, columns, changes, skipped, by, onProgress }) {
      let added = 0;
      let updated = 0;
      for (const [index, change] of changes.entries()) {
        // A short pause for the first rows shows the progress; a large file doesn't crawl.
        if (index < MOCK_SLOW_ROWS) await wait(ROW_DELAY_MS);
        await applyChange(catalogue, change);
        const isUpdate = change.list === 'languages' ? change.exists : Boolean(change.id);
        if (isUpdate) updated += 1;
        else added += 1;
        onProgress?.(index + 1);
      }
      const saved = stored(
        {
          id: `imp_${Date.now()}`,
          fileName,
          list,
          importedAt: iso(new Date()),
          by,
          added,
          updated,
          columns,
        },
        skipped,
      );
      imports = [saved, ...imports];
      return { ...saved.record };
    },
  };
}
