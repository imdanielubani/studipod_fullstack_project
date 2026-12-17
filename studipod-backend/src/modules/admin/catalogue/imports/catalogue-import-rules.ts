// Row rules for catalogue CSV imports. The dashboard previews a file with the same rules;
// the server checks every row again before anything is saved.

import {
  EXAM_COLUMNS,
  examFieldDiff,
  readExamFields,
  type ExamFieldChanges,
  type ExamFields,
} from './exam-import-fields';

export const IMPORT_LISTS = ['exams', 'professions', 'languages'] as const;
export type ImportListKey = (typeof IMPORT_LISTS)[number];

export const IMPORT_COLUMNS: Record<ImportListKey, readonly string[]> = {
  exams: EXAM_COLUMNS,
  professions: ['name', 'group', 'popular', 'live'],
  languages: ['code', 'name', 'live'],
};

/** `cell` fits the longest field (About, 1,000 characters) with room to spare. */
export const IMPORT_LIMITS = { rows: 1_000, cell: 2_000, name: 120 } as const;

export type RowOutcome = 'new' | 'update' | 'unchanged' | 'skipped';
export interface RowDisplay {
  readonly item: string;
  readonly detail: string;
  readonly flag: string;
}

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

export interface CheckedRow {
  readonly row: number;
  readonly values: readonly string[];
  readonly display: RowDisplay;
  readonly outcome: RowOutcome;
  readonly note: string | null;
  readonly change?: RowChange;
}

/** What the catalogue holds now, live and hidden. */
export interface ImportCatalogue {
  readonly exams: readonly ({
    id: string;
    name: string;
    countryCode: string;
    live: boolean;
  } & ExamFields)[];
  readonly countryCodes: ReadonlySet<string>;
  readonly professions: readonly {
    id: string;
    name: string;
    groupId: string;
    groupName: string;
    popular: boolean;
    live: boolean;
  }[];
  readonly groups: readonly { id: string; name: string }[];
  readonly languages: readonly { code: string; name: string; live: boolean }[];
}

const clean = (value: string | undefined): string => (value ?? '').trim().replace(/\s+/g, ' ');
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const yesNo = (value: boolean): string => (value ? 'Yes' : 'No');

/** yes/no (also true/false, y/n and 1/0); empty means `fallback`; anything else is null. */
export function readYesNo(value: string, fallback: boolean): boolean | null {
  const text = value.trim().toLowerCase();
  if (text === '') return fallback;
  if (['yes', 'y', 'true', '1'].includes(text)) return true;
  if (['no', 'n', 'false', '0'].includes(text)) return false;
  return null;
}

const liveChange = (wasLive: boolean, live: boolean): string | null =>
  wasLive === live ? null : wasLive ? 'Live → Hidden' : 'Hidden → Live';

type RowCheck = Omit<CheckedRow, 'row' | 'values'>;
const skip = (display: RowDisplay, note: string): RowCheck => ({
  display,
  outcome: 'skipped',
  note,
});
const nameProblem = (name: string): string | null =>
  !name
    ? 'Name is empty'
    : name.length > IMPORT_LIMITS.name
      ? `Name is longer than ${IMPORT_LIMITS.name} characters`
      : null;

function checkExam(cells: Record<string, string>, data: ImportCatalogue): RowCheck {
  const name = clean(cells.name);
  const code = clean(cells.country_code).toUpperCase();
  const liveCell = clean(cells.live);
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.exams.find((e) => e.countryCode === code && same(e.name, name));
  const display = {
    item: name || '(empty)',
    detail: code,
    flag: live === null ? liveCell : yesNo(live ?? existing?.live ?? true),
  };
  const problem = nameProblem(name);
  if (problem) return skip(display, problem);
  if (!code) return skip(display, 'Country code is empty');
  if (/^[A-Z]{3}$/.test(code)) return skip(display, 'Use the 2-letter country code, like US');
  if (!data.countryCodes.has(code)) return skip(display, `Unknown country code ${code}`);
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
  const groupName = (id: string | null): string =>
    id === null ? 'No category' : (data.groups.find((g) => g.id === id)?.name ?? id);
  const { changes, notes } = examFieldDiff(read.fields, existing, groupName);
  const status = live === undefined ? null : liveChange(existing.live, live);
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

function checkProfession(cells: Record<string, string>, data: ImportCatalogue): RowCheck {
  const name = clean(cells.name);
  const groupName = clean(cells.group);
  const popularCell = clean(cells.popular);
  const liveCell = clean(cells.live);
  // An empty cell keeps what an existing profession has; a new one is not popular and is live.
  const popular = popularCell ? readYesNo(popularCell, false) : undefined;
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.professions.find((p) => same(p.name, name));
  const wasLive = existing ? existing.live : undefined;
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
    liveChange(existing.live, change.live),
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

function checkLanguage(cells: Record<string, string>, data: ImportCatalogue): RowCheck {
  const code = clean(cells.code).toLowerCase();
  const liveCell = clean(cells.live);
  // An empty cell keeps what an existing language has; a new one is shown.
  const live = liveCell ? readYesNo(liveCell, true) : undefined;
  const existing = data.languages.find((l) => l.code === code);
  const wasLive = existing ? existing.live : undefined;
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
    liveChange(existing.live, change.live),
  ].filter((note): note is string => note !== null);
  return notes.length > 0
    ? { display, outcome: 'update', note: notes.join(' · '), change }
    : { display, outcome: 'unchanged', note: 'Already in the list' };
}

const CHECKERS: Record<
  ImportListKey,
  (cells: Record<string, string>, data: ImportCatalogue) => RowCheck
> = {
  exams: checkExam,
  professions: checkProfession,
  languages: checkLanguage,
};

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

/** Checks rows given in template column order. A repeat of an earlier row is skipped. */
export function checkRows(
  list: ImportListKey,
  rows: readonly { row: number; values: readonly string[] }[],
  data: ImportCatalogue,
): CheckedRow[] {
  const columns = IMPORT_COLUMNS[list];
  const seen = new Map<string, number>();
  return rows.map(({ row, values }) => {
    const cells = Object.fromEntries(columns.map((column, i) => [column, values[i] ?? '']));
    const kept = columns.map((_, i) => values[i] ?? '');
    const result = CHECKERS[list](cells, data);
    const key = rowKey(list, cells, result.outcome);
    if (key !== null) {
      const first = seen.get(key);
      if (first !== undefined)
        return {
          row,
          values: kept,
          display: result.display,
          outcome: 'skipped',
          note: `Same as row ${first}`,
        };
      seen.set(key, row);
    }
    return { row, values: kept, ...result };
  });
}
