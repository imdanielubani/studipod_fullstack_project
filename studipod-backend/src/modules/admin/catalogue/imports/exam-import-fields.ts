// How the exam import reads and writes the Exam directory columns. The dashboard keeps an
// identical copy (examination-management/lib/exam-import-fields.ts) so its preview matches.

/** Exam template columns, in the order of the Add exam form. */
export const EXAM_COLUMNS = [
  'name',
  'country_code',
  'category',
  'exam_body',
  'summary',
  'about',
  'covers',
  'usual_months',
  'live',
] as const;

/** Columns an exams file must have. Any other column left out keeps what each exam has. */
export const EXAM_REQUIRED_COLUMNS = ['name', 'country_code'] as const;

/** The same limits as the exam form. */
export const EXAM_FIELD_LIMITS = {
  organisation: 120,
  summary: 160,
  about: 1000,
  covers: 12,
  cover: 80,
} as const;

/** Clears a category, what it covers or the usual months. */
export const NONE = 'none';
const ALL_YEAR = 'all year';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;
const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const tidy = (value: string): string => value.trim().replace(/\s+/g, ' ');
const isNone = (value: string): boolean => value.trim().toLowerCase() === NONE;

/** A field read from a cell: `keep` when the cell is empty, or a problem to skip the row with. */
export type Read<T> = { kind: 'keep' } | { kind: 'set'; value: T } | { kind: 'bad'; note: string };
const keep = { kind: 'keep' } as const;
const set = <T>(value: T): Read<T> => ({ kind: 'set', value });
const bad = (note: string): { kind: 'bad'; note: string } => ({ kind: 'bad', note });

/** A text field: tidied (about keeps its line breaks), within its limit. */
export function readText(
  cell: string,
  label: string,
  limit: number,
  keepLines = false,
): Read<string> {
  const value = keepLines ? cell.trim() : tidy(cell);
  if (!value) return keep;
  return value.length > limit ? bad(`${label} is longer than ${limit} characters`) : set(value);
}

/** A category by name (or id); "none" for no category. */
export function readCategory(
  cell: string,
  groups: readonly { id: string; name: string }[],
): Read<string | null> {
  const value = tidy(cell);
  if (!value) return keep;
  if (isNone(value)) return set(null);
  const lower = value.toLowerCase();
  const group = groups.find((g) => g.name.toLowerCase() === lower || g.id.toLowerCase() === lower);
  return group ? set(group.id) : bad(`Unknown category ${value}`);
}

/** Subjects separated by ";" (or line breaks), in order, without repeats; "none" for none. */
export function readCovers(cell: string): Read<string[]> {
  if (!cell.trim()) return keep;
  if (isNone(cell)) return set([]);
  const seen = new Set<string>();
  const covers = cell
    .split(/[;\n]/)
    .map(tidy)
    .filter((line) => {
      const key = line.toLowerCase();
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (covers.length > EXAM_FIELD_LIMITS.covers)
    return bad(`What it covers has more than ${EXAM_FIELD_LIMITS.covers} subjects`);
  if (covers.some((line) => line.length > EXAM_FIELD_LIMITS.cover))
    return bad(`A subject in what it covers is longer than ${EXAM_FIELD_LIMITS.cover} characters`);
  return set(covers);
}

/** "Mar; Sep", "March, September", "3; 9" or "All year"; "none" for not stated. */
export function readMonths(cell: string): Read<number[]> {
  const value = tidy(cell).toLowerCase();
  if (!value) return keep;
  if (value === NONE) return set([]);
  if (value === ALL_YEAR) return set(MONTHS.map((_, i) => i + 1));
  const months = new Set<number>();
  for (const token of value.split(/[;,/\s]+/).filter(Boolean)) {
    const number = /^\d{1,2}$/.test(token) ? Number(token) : 0;
    const named = token.length >= 3 ? MONTHS.findIndex((m) => m.startsWith(token)) + 1 : 0;
    const month = number >= 1 && number <= 12 ? number : named;
    if (!month) return bad(`Unknown month ${token}`);
    months.add(month);
  }
  return set([...months].sort((a, b) => a - b));
}

/** Months as the template writes them: "Mar; Sep", or "All year". Empty: not stated. */
export function monthsText(months: readonly number[]): string {
  if (months.length === 12) return 'All year';
  return months.map((m) => MONTH_LABELS[m - 1] ?? String(m)).join('; ');
}

/** What it covers as the template writes it. */
export const coversText = (covers: readonly string[]): string => covers.join('; ');

export interface ExamFields {
  groupId: string | null;
  organisation: string;
  summary: string;
  about: string;
  covers: string[];
  usualMonths: number[];
}

export type ExamFieldChanges = Partial<ExamFields>;

/** Reads the Exam directory cells of one row. */
export function readExamFields(
  cells: Record<string, string>,
  groups: readonly { id: string; name: string }[],
): { fields: ExamFieldChanges } | { note: string } {
  const reads = {
    groupId: readCategory(cells.category ?? '', groups),
    organisation: readText(cells.exam_body ?? '', 'Exam body', EXAM_FIELD_LIMITS.organisation),
    summary: readText(cells.summary ?? '', 'Summary', EXAM_FIELD_LIMITS.summary),
    about: readText(cells.about ?? '', 'About', EXAM_FIELD_LIMITS.about, true),
    covers: readCovers(cells.covers ?? ''),
    usualMonths: readMonths(cells.usual_months ?? ''),
  };
  for (const read of Object.values(reads)) if (read.kind === 'bad') return { note: read.note };
  const value = <T>(read: Read<T>): T | undefined => (read.kind === 'set' ? read.value : undefined);
  const fields: ExamFieldChanges = {};
  const groupId = value(reads.groupId);
  if (groupId !== undefined) fields.groupId = groupId;
  const organisation = value(reads.organisation);
  if (organisation !== undefined) fields.organisation = organisation;
  const summary = value(reads.summary);
  if (summary !== undefined) fields.summary = summary;
  const about = value(reads.about);
  if (about !== undefined) fields.about = about;
  const covers = value(reads.covers);
  if (covers !== undefined) fields.covers = covers;
  const usualMonths = value(reads.usualMonths);
  if (usualMonths !== undefined) fields.usualMonths = usualMonths;
  return { fields };
}

const sameList = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/** The fields that differ from the exam as it is, and a note for each. */
export function examFieldDiff(
  fields: ExamFieldChanges,
  existing: ExamFields,
  groupName: (id: string | null) => string,
): { changes: ExamFieldChanges; notes: string[] } {
  const changes: ExamFieldChanges = {};
  const notes: string[] = [];
  if (fields.groupId !== undefined && fields.groupId !== existing.groupId) {
    changes.groupId = fields.groupId;
    notes.push(`Category: ${groupName(existing.groupId)} → ${groupName(fields.groupId)}`);
  }
  const texts = [
    ['organisation', 'Exam body'],
    ['summary', 'Summary'],
    ['about', 'About'],
  ] as const;
  for (const [key, label] of texts) {
    const value = fields[key];
    if (value !== undefined && value !== existing[key]) {
      changes[key] = value;
      notes.push(`${label} changed`);
    }
  }
  if (fields.covers !== undefined && !sameList(fields.covers, existing.covers)) {
    changes.covers = fields.covers;
    notes.push('What it covers changed');
  }
  if (fields.usualMonths !== undefined && !sameList(fields.usualMonths, existing.usualMonths)) {
    changes.usualMonths = fields.usualMonths;
    notes.push(`Usual months: ${monthsText(fields.usualMonths) || 'not stated'}`);
  }
  return { changes, notes };
}
