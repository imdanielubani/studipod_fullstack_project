import {
  CATALOGUE_LIMITS,
  type CatalogueCountry,
  type CatalogueExam,
  type CatalogueLanguage,
  type CatalogueProfession,
  type ProfessionGroup,
} from '../api/contract';
import type { CsvTable } from './csv';
import {
  coversText,
  EXAM_COLUMNS,
  EXAM_REQUIRED_COLUMNS,
  examFieldDiff,
  monthsText,
  readExamFields,
  type ExamFieldChanges,
} from './exam-import-fields';

/** The lists that can be imported from and exported to CSV. */
export const IMPORT_LISTS = ['exams', 'professions', 'languages'] as const;
export type ImportListKey = (typeof IMPORT_LISTS)[number];

/** File limits, as the import card states them. */
export const IMPORT_LIMITS = { rows: 1_000, bytes: 2 * 1024 * 1024, cell: 2_000 } as const;

type ListInfo = {
  label: string;
  /** "exam" / "exams" in sentences. */
  one: string;
  many: string;
  columns: ReadonlyArray<string>;
  /** Columns a file must have; any other column left out keeps what each item has. */
  required: ReadonlyArray<string>;
  /** Template card text. */
  templateNote: string;
  /** How to fill the harder columns, under the note. */
  templateTips?: ReadonlyArray<string>;
  /** Check table headers: the item, its detail and the yes/no column. */
  headers: { item: string; detail: string; flag: string };
  templateRows: ReadonlyArray<ReadonlyArray<string>>;
};

export const LIST_INFO: Record<ImportListKey, ListInfo> = {
  exams: {
    label: 'Exams',
    one: 'exam',
    many: 'exams',
    columns: EXAM_COLUMNS,
    required: EXAM_REQUIRED_COLUMNS,
    templateNote:
      'Columns: name, country_code, category, exam_body, summary, about, covers, usual_months, live. Only name and country_code are needed. A row with the same name and country as an existing exam updates it.',
    templateTips: [
      'An empty cell keeps what the exam already has.',
      'category: a category name, like Health.',
      'covers: subjects separated by ";", up to 12.',
      'usual_months: like "Mar; Sep", or "All year".',
      'Write "none" to clear a category, covers or usual months.',
    ],
    headers: { item: 'Exam', detail: 'Country', flag: 'Live' },
    // Real exams that are not in the catalogue yet, so an unedited template changes nothing that exists.
    templateRows: [
      [
        'MRCEM Primary',
        'GB',
        'Health',
        'Royal College of Emergency Medicine',
        'Basic sciences for emergency medicine trainees.',
        'A multiple choice exam on the sciences that underpin emergency medicine.',
        'Anatomy; Physiology; Pharmacology; Pathology',
        '',
        'yes',
      ],
      [
        'NCLEX-PN',
        'US',
        'Health',
        'National Council of State Boards of Nursing',
        'The licensing exam for practical nurses in the United States.',
        '',
        '',
        'All year',
        'no',
      ],
    ],
  },
  professions: {
    label: 'Professions',
    one: 'profession',
    many: 'professions',
    columns: ['name', 'group', 'popular', 'live'],
    required: ['name'],
    templateNote:
      'Columns: name, group, popular, live. A row with the same name as an existing profession updates it.',
    templateTips: [
      'An empty cell keeps what the profession already has.',
      'group: a profession group name, like Health or Tech. A new profession needs one.',
      'popular: yes to show it in the first list candidates see. Empty for a new one: no.',
      'live: yes or no. Empty for a new one: yes.',
    ],
    headers: { item: 'Profession', detail: 'Group', flag: 'Live' },
    // Not in the catalogue yet, so an unedited template changes nothing that exists.
    templateRows: [
      ['Occupational therapist', 'Health', 'no', 'yes'],
      ['Machine learning engineer', 'Tech', 'no', 'yes'],
    ],
  },
  languages: {
    label: 'Languages',
    one: 'language',
    many: 'languages',
    columns: ['code', 'name', 'live'],
    required: ['code', 'name'],
    templateNote:
      'Columns: code, name, live. A row with the same code as an existing language updates it.',
    templateTips: [
      'code: the 2-letter ISO 639-1 code, like tl.',
      'An empty name or live keeps what the language already has.',
      'live: yes or no. Empty for a new one: yes.',
    ],
    headers: { item: 'Language', detail: 'Code', flag: 'Shown' },
    // Not in the catalogue yet, so an unedited template changes nothing that exists.
    templateRows: [
      ['tl', 'Tagalog', 'yes'],
      ['am', 'Amharic', 'yes'],
    ],
  },
};

/** "1 exam", "12 exams". */
export function countOf(list: ImportListKey, count: number): string {
  const { one, many } = LIST_INFO[list];
  return `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;
}

/** What the import does with one row of the file. */
export type RowOutcome = 'new' | 'update' | 'unchanged' | 'skipped';

export type CheckedRow = {
  /** Line in the file (the header is line 1). */
  row: number;
  /** The row's cells in template column order. */
  values: ReadonlyArray<string>;
  display: { item: string; detail: string; flag: string };
  outcome: RowOutcome;
  /** "Live → Hidden", "Unknown country code ZZ"… */
  note: string | null;
  /** The change to apply, for new and updated rows. */
  change?: RowChange;
};

export type RowChange =
  | ({
      list: 'exams';
      id?: string;
      name: string;
      countryCode: string;
      /** Left out: an existing exam keeps its status. */
      live?: boolean;
    } & ExamFieldChanges)
  | {
      list: 'professions';
      id?: string;
      name: string;
      groupId: string;
      popular: boolean;
      live: boolean;
    }
  | { list: 'languages'; exists: boolean; code: string; name: string; live: boolean };

export type ImportCheck = {
  list: ImportListKey;
  fileName: string;
  columns: ReadonlyArray<string>;
  rows: ReadonlyArray<CheckedRow>;
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
};

export type CatalogueSnapshot = {
  exams: ReadonlyArray<CatalogueExam>;
  countries: ReadonlyArray<CatalogueCountry>;
  professions: ReadonlyArray<CatalogueProfession>;
  groups: ReadonlyArray<ProfessionGroup>;
  languages: ReadonlyArray<CatalogueLanguage>;
};

/** A file that can't be checked at all: why, in a sentence after "… can’t be imported". */
export type FileProblem = { title: string; detail: string };

/** Header columns the template needs that the file lacks. */
export function missingColumns(list: ImportListKey, header: ReadonlyArray<string>): string[] {
  return LIST_INFO[list].required.filter((column) => !header.includes(column));
}

/** Checks the file as a whole before any row: columns, size and row count. */
export function fileProblem(
  list: ImportListKey,
  fileName: string,
  table: CsvTable,
): FileProblem | null {
  const title = `${fileName} can’t be imported`;
  const missing = missingColumns(list, table.header);
  if (table.header.length === 0) {
    return { title, detail: 'The file is empty. Download the template and add your rows to it.' };
  }
  if (missing.length > 0) {
    return {
      title,
      detail: `The columns don’t match the ${LIST_INFO[list].many} template. Missing: ${missing.join(', ')}. Download the template and copy your rows into it.`,
    };
  }
  if (table.rows.length === 0) {
    return { title, detail: 'It has a header but no rows under it. Add your rows and try again.' };
  }
  if (table.rows.length > IMPORT_LIMITS.rows) {
    return {
      title,
      detail: `It has ${table.rows.length.toLocaleString('en-GB')} rows; the limit is ${IMPORT_LIMITS.rows.toLocaleString('en-GB')}. Split it into smaller files.`,
    };
  }
  const long = table.rows.findIndex((cells) =>
    cells.some((cell) => cell.length > IMPORT_LIMITS.cell),
  );
  if (long >= 0) {
    return {
      title,
      detail: `Row ${long + 2} has a cell longer than ${IMPORT_LIMITS.cell.toLocaleString('en-GB')} characters. Shorten it and try again.`,
    };
  }
  return null;
}

const clean = (value: string | undefined) => (value ?? '').trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** yes/no (also true/false, y/n and 1/0); empty means `fallback`; anything else is null. */
export function readYesNo(value: string, fallback: boolean): boolean | null {
  const text = value.trim().toLowerCase();
  if (text === '') return fallback;
  if (['yes', 'y', 'true', '1'].includes(text)) return true;
  if (['no', 'n', 'false', '0'].includes(text)) return false;
  return null;
}

const yesNo = (value: boolean) => (value ? 'Yes' : 'No');
const liveChange = (wasLive: boolean, live: boolean) =>
  wasLive === live ? null : wasLive ? 'Live → Hidden' : 'Hidden → Live';

type RowCheck = Omit<CheckedRow, 'row' | 'values'>;
const skip = (display: CheckedRow['display'], note: string): RowCheck => ({
  display,
  outcome: 'skipped',
  note,
});
const nameProblem = (name: string) =>
  !name
    ? 'Name is empty'
    : name.length > CATALOGUE_LIMITS.name
      ? `Name is longer than ${CATALOGUE_LIMITS.name} characters`
      : null;

function checkExam(cells: Record<string, string>, data: CatalogueSnapshot): RowCheck {
  const name = clean(cells.name);
  const code = clean(cells.country_code).toUpperCase();
  const liveCell = clean(cells.live);
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.exams.find((e) => e.countryCode === code && same(e.name, name));
  const wasLive = existing ? existing.status === 'live' : undefined;
  const display = {
    item: name || '(empty)',
    detail: code,
    flag: live === null ? liveCell : yesNo(live ?? wasLive ?? true),
  };
  const problem = nameProblem(name);
  if (problem) return skip(display, problem);
  if (!code) return skip(display, 'Country code is empty');
  if (/^[A-Z]{3}$/.test(code)) return skip(display, 'Use the 2-letter country code, like US');
  if (!data.countries.some((c) => c.code === code))
    return skip(display, `Unknown country code ${code}`);
  if (live === null) return skip(display, '“live” must be yes or no');
  const read = readExamFields(cells, data.groups);
  if ('note' in read) return skip(display, read.note);

  if (!existing)
    return {
      display,
      outcome: 'new',
      note: null,
      change: { list: 'exams', name, countryCode: code, live: live ?? true, ...read.fields },
    };
  const groupName = (id: string | null) =>
    id === null ? 'No category' : (data.groups.find((g) => g.id === id)?.name ?? id);
  const { changes, notes } = examFieldDiff(read.fields, existing, groupName);
  const status = live === undefined ? null : liveChange(existing.status === 'live', live);
  if (status) notes.push(status);
  return notes.length > 0
    ? {
        display,
        outcome: 'update',
        note: notes.join(' · '),
        change: {
          list: 'exams',
          id: existing.id,
          name,
          countryCode: code,
          ...(status ? { live } : {}),
          ...changes,
        },
      }
    : { display, outcome: 'unchanged', note: 'Already in the list' };
}

function checkProfession(cells: Record<string, string>, data: CatalogueSnapshot): RowCheck {
  const name = clean(cells.name);
  const groupName = clean(cells.group);
  const popularCell = clean(cells.popular);
  const liveCell = clean(cells.live);
  // An empty cell keeps what an existing profession has; a new one is not popular and is live.
  const popular = popularCell ? readYesNo(popularCell, false) : undefined;
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.professions.find((p) => same(p.name, name));
  const wasLive = existing ? existing.status === 'live' : undefined;
  const group = groupName ? data.groups.find((g) => same(g.name, groupName)) : undefined;
  const display = {
    item: name || '(empty)',
    detail: group?.name ?? (groupName || (existing?.groupName ?? '')),
    flag: live === null ? liveCell : yesNo(live ?? wasLive ?? true),
  };
  const problem = nameProblem(name);
  if (problem) return skip(display, problem);
  if (groupName && !group) return skip(display, `Unknown group ${groupName}`);
  const groupId = group?.id ?? existing?.groupId;
  if (!groupId) return skip(display, 'Group is empty');
  if (popular === null) return skip(display, '“popular” must be yes or no');
  if (live === null) return skip(display, '“live” must be yes or no');
  const change = {
    list: 'professions' as const,
    name,
    groupId,
    popular: popular ?? existing?.popular ?? false,
    live: live ?? wasLive ?? true,
  };
  if (!existing) return { display, outcome: 'new', note: null, change };
  const notes = [
    existing.groupId === groupId
      ? null
      : `Group: ${existing.groupName} → ${group?.name ?? groupId}`,
    existing.popular === change.popular
      ? null
      : change.popular
        ? 'Added to popular'
        : 'Removed from popular',
    liveChange(existing.status === 'live', change.live),
  ].filter((note): note is string => note !== null);
  return notes.length > 0
    ? {
        display,
        outcome: 'update',
        note: notes.join(' · '),
        change: { ...change, id: existing.id },
      }
    : { display, outcome: 'unchanged', note: 'Already in the list' };
}

function checkLanguage(cells: Record<string, string>, data: CatalogueSnapshot): RowCheck {
  const code = clean(cells.code).toLowerCase();
  const liveCell = clean(cells.live);
  // An empty cell keeps what an existing language has; a new one is shown.
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.languages.find((l) => l.code === code);
  const wasLive = existing ? existing.status === 'live' : undefined;
  const name = clean(cells.name) || (existing?.name ?? '');
  const display = {
    item: name || '(empty)',
    detail: code,
    flag: live === null ? liveCell : yesNo(live ?? wasLive ?? true),
  };
  const problem = nameProblem(name);
  if (problem) return skip(display, problem);
  if (!/^[a-z]{2,3}$/.test(code)) return skip(display, 'Use the ISO 639-1 code, like tl');
  if (live === null) return skip(display, '“live” must be yes or no');
  // Names are unique: another language with this name would make the import fail.
  if (data.languages.some((l) => l.code !== code && same(l.name, name)))
    return skip(display, `${name} is already in the list with another code`);
  const change = {
    list: 'languages' as const,
    exists: Boolean(existing),
    code,
    name,
    live: live ?? wasLive ?? true,
  };
  if (!existing) return { display, outcome: 'new', note: null, change };
  const notes = [
    existing.name === name ? null : `Renamed from ${existing.name}`,
    liveChange(existing.status === 'live', change.live),
  ].filter((note): note is string => note !== null);
  return notes.length > 0
    ? { display, outcome: 'update', note: notes.join(' · '), change }
    : { display, outcome: 'unchanged', note: 'Already in the list' };
}

const CHECKERS: Record<
  ImportListKey,
  (cells: Record<string, string>, data: CatalogueSnapshot) => RowCheck
> = { exams: checkExam, professions: checkProfession, languages: checkLanguage };

/** The key that makes two rows the same item, to catch repeats within one file. */
function rowKey(
  list: ImportListKey,
  cells: Record<string, string>,
  outcome: RowOutcome,
): string | null {
  if (outcome === 'skipped') return null;
  if (list === 'exams')
    return `${clean(cells.country_code).toUpperCase()}|${clean(cells.name).toLowerCase()}`;
  if (list === 'professions') return clean(cells.name).toLowerCase();
  return clean(cells.code).toLowerCase();
}

/** Checks every row of a file against the catalogue. Nothing changes until it is imported. */
export function checkImport(
  list: ImportListKey,
  fileName: string,
  table: CsvTable,
  data: CatalogueSnapshot,
): ImportCheck {
  const { columns } = LIST_INFO[list];
  const seen = new Map<string, number>();
  const rows = table.rows.map((cells, index): CheckedRow => {
    const byColumn = Object.fromEntries(table.header.map((column, i) => [column, cells[i] ?? '']));
    const row = index + 2;
    const values = columns.map((column) => byColumn[column] ?? '');
    const result = CHECKERS[list](byColumn, data);
    const key = rowKey(list, byColumn, result.outcome);
    if (key !== null) {
      const first = seen.get(key);
      if (first !== undefined)
        return {
          row,
          values,
          display: result.display,
          outcome: 'skipped',
          note: `Same as row ${first}`,
        };
      seen.set(key, row);
    }
    return { row, values, ...result };
  });
  const count = (outcome: RowOutcome) => rows.filter((r) => r.outcome === outcome).length;
  return {
    list,
    fileName,
    columns,
    rows,
    added: count('new'),
    updated: count('update'),
    unchanged: count('unchanged'),
    skipped: count('skipped'),
  };
}

/** Rows that will change the catalogue when imported. */
export const importableRows = (check: ImportCheck) =>
  check.rows.filter((row) => row.outcome === 'new' || row.outcome === 'update');

/**
 * The rows the check popup shows: the first few in file order, always
 * including some skipped ones so problems are visible.
 */
export function previewRows(rows: ReadonlyArray<CheckedRow>, limit: number): CheckedRow[] {
  const skipped = rows.filter((row) => row.outcome === 'skipped').slice(0, Math.ceil(limit / 2));
  const others = rows.filter((row) => row.outcome !== 'skipped').slice(0, limit - skipped.length);
  return [...others, ...skipped].sort((a, b) => a.row - b.row).slice(0, limit);
}

/** Skipped rows as CSV cells: the template columns plus why each was skipped. */
export function skippedRowsTable(
  columns: ReadonlyArray<string>,
  rows: ReadonlyArray<Pick<CheckedRow, 'row' | 'values' | 'note'>>,
): { header: string[]; rows: string[][] } {
  return {
    header: ['row', ...columns, 'why_skipped'],
    rows: rows.map((row) => [String(row.row), ...row.values, row.note ?? '']),
  };
}

/** "exams-nigeria-dec.csv" → "exams-nigeria-dec-skipped.csv". */
export function skippedFileName(fileName: string): string {
  return `${fileName.replace(/\.csv$/i, '')}-skipped.csv`;
}

export type ExportFilter = {
  list: ImportListKey;
  /** Exams: a country code, or "all". Professions: a group id, or "all". */
  scope: string;
  status: 'all' | 'live' | 'hidden';
};

type ExportRow = { live: boolean; cells: string[] };

/** The rows an export downloads, in the template's columns so the file can be imported again. */
export function exportRows(filter: ExportFilter, data: CatalogueSnapshot): ExportRow[] {
  const yes = (value: boolean) => (value ? 'yes' : 'no');
  const rows: ExportRow[] =
    filter.list === 'exams'
      ? data.exams
          .filter((e) => filter.scope === 'all' || e.countryCode === filter.scope)
          .map((e) => ({
            live: e.status === 'live',
            cells: [
              e.name,
              e.countryCode,
              e.groupName ?? '',
              e.organisation,
              e.summary,
              e.about,
              coversText(e.covers),
              monthsText(e.usualMonths),
              yes(e.status === 'live'),
            ],
          }))
      : filter.list === 'professions'
        ? data.professions
            .filter((p) => filter.scope === 'all' || p.groupId === filter.scope)
            .map((p) => ({
              live: p.status === 'live',
              cells: [p.name, p.groupName, yes(p.popular), yes(p.status === 'live')],
            }))
        : data.languages.map((l) => ({
            live: l.status === 'live',
            cells: [l.code, l.name, yes(l.status === 'live')],
          }));
  return rows.filter((row) => filter.status === 'all' || (filter.status === 'live') === row.live);
}
