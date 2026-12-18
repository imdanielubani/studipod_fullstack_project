// How an import's changes are written: a batch of rows is sent as one JSON parameter and
// written by one INSERT … SELECT or UPDATE … FROM jsonb_to_recordset statement. A 50,000-row
// file is 50 statements instead of 50,000. Prisma's createMany was tried first: building
// 12,000 parameters a batch took over a second each, a minute for 50,000 exams.

import { CatalogueStatus, Prisma } from '../../../../database/prisma/generated/client';
import { slugify } from '../admin-catalogue.constants';
import type { ImportCatalogue, RowChange } from './catalogue-import-rules';

/** Rows per statement: about 1 MB of JSON for exams with long About text. */
export const WRITE_BATCH_ROWS = 1_000;

/** A new exam, named as its table's columns; updated_by_id is the administrator importing. */
export interface ExamCreate {
  id: string;
  name: string;
  country_code: string;
  group_id: string | null;
  organisation: string;
  summary: string;
  about: string;
  covers: string[];
  usual_months: number[];
  status: CatalogueStatus;
  sort_order: number;
}
export interface ProfessionCreate {
  id: string;
  name: string;
  group_id: string;
  popular: boolean;
  status: CatalogueStatus;
  sort_order: number;
}
export interface LanguageCreate {
  code: string;
  name: string;
  status: CatalogueStatus;
  sort_order: number;
}

/** An exam's directory fields and status after the import: what it had, with the row's changes. */
export interface ExamUpdate {
  id: string;
  group_id: string | null;
  organisation: string;
  summary: string;
  about: string;
  covers: string[];
  usual_months: number[];
  status: CatalogueStatus;
}
export interface ProfessionUpdate {
  id: string;
  group_id: string;
  popular: boolean;
  status: CatalogueStatus;
}
export interface LanguageUpdate {
  code: string;
  name: string;
  status: CatalogueStatus;
}

export interface ImportWrites {
  creates: { exams: ExamCreate[]; professions: ProfessionCreate[]; languages: LanguageCreate[] };
  updates: { exams: ExamUpdate[]; professions: ProfessionUpdate[]; languages: LanguageUpdate[] };
}

/** The highest sortOrder of each list now; new rows follow it in file order. */
export interface NextOrders {
  exams: number;
  professions: number;
  languages: number;
}

const status = (live: boolean): CatalogueStatus =>
  live ? CatalogueStatus.LIVE : CatalogueStatus.HIDDEN;

/** `base`, or `base-2`, `base-3`… when taken; the new id is reserved for the rest of the import. */
export function freeId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/**
 * Turns the changes, in file order, into rows to create and rows to update. Ids and sort
 * orders are given in file order, exactly as one-at-a-time creates would.
 */
export function planWrites(
  changes: readonly RowChange[],
  data: ImportCatalogue,
  order: NextOrders,
): ImportWrites {
  const writes: ImportWrites = {
    creates: { exams: [], professions: [], languages: [] },
    updates: { exams: [], professions: [], languages: [] },
  };
  const taken = {
    exams: new Set(data.exams.map((e) => e.id)),
    professions: new Set(data.professions.map((p) => p.id)),
  };
  const exams = new Map(data.exams.map((e) => [e.id, e]));
  const next = { ...order };
  for (const change of changes) {
    if (change.list === 'exams') {
      const { id: existingId, name, countryCode, live } = change;
      const existing = existingId ? exams.get(existingId) : undefined;
      if (existing) {
        writes.updates.exams.push({
          id: existing.id,
          group_id: change.groupId === undefined ? existing.groupId : change.groupId,
          organisation: change.organisation ?? existing.organisation,
          summary: change.summary ?? existing.summary,
          about: change.about ?? existing.about,
          covers: change.covers ?? existing.covers,
          usual_months: change.usualMonths ?? existing.usualMonths,
          status: status(live ?? existing.live),
        });
        continue;
      }
      writes.creates.exams.push({
        id: freeId(`${countryCode.toLowerCase()}-${slugify(name)}`, taken.exams),
        name,
        country_code: countryCode,
        group_id: change.groupId ?? null,
        organisation: change.organisation ?? '',
        summary: change.summary ?? '',
        about: change.about ?? '',
        covers: change.covers ?? [],
        usual_months: change.usualMonths ?? [],
        status: status(live ?? true),
        sort_order: (next.exams += 1),
      });
      continue;
    }
    if (change.list === 'professions') {
      if (change.id) {
        writes.updates.professions.push({
          id: change.id,
          group_id: change.groupId,
          popular: change.popular,
          status: status(change.live),
        });
        continue;
      }
      writes.creates.professions.push({
        id: freeId(slugify(change.name), taken.professions),
        name: change.name,
        group_id: change.groupId,
        popular: change.popular,
        status: status(change.live),
        sort_order: (next.professions += 1),
      });
      continue;
    }
    if (change.exists) {
      writes.updates.languages.push({
        code: change.code,
        name: change.name,
        status: status(change.live),
      });
      continue;
    }
    writes.creates.languages.push({
      code: change.code,
      name: change.name,
      status: status(change.live),
      sort_order: (next.languages += 1),
    });
  }
  return writes;
}

/** `items` in slices of `size`. */
export function batches<T>(items: readonly T[], size = WRITE_BATCH_ROWS): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    out.push(items.slice(start, start + size));
  return out;
}

const json = (rows: readonly object[]): string => JSON.stringify(rows);

/** Saves every planned row inside the import's transaction. Updates first, then new rows. */
export async function writeImport(
  tx: Prisma.TransactionClient,
  writes: ImportWrites,
  actorId: string,
): Promise<void> {
  const now = new Date();
  for (const rows of batches(writes.updates.exams))
    await tx.$executeRaw`
      UPDATE catalogue_exams AS e SET
        group_id = v.group_id,
        organisation = v.organisation,
        summary = v.summary,
        about = v.about,
        covers = v.covers,
        usual_months = v.usual_months,
        status = v.status::"CatalogueStatus",
        updated_by_id = ${actorId}::uuid,
        updated_at = ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(
        id text, group_id text, organisation text, summary text, about text,
        covers text[], usual_months int[], status text
      )
      WHERE e.id = v.id`;
  for (const rows of batches(writes.updates.professions))
    await tx.$executeRaw`
      UPDATE catalogue_professions AS p SET
        group_id = v.group_id,
        popular = v.popular,
        status = v.status::"CatalogueStatus",
        updated_by_id = ${actorId}::uuid,
        updated_at = ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(
        id text, group_id text, popular boolean, status text
      )
      WHERE p.id = v.id`;
  for (const rows of batches(writes.updates.languages))
    await tx.$executeRaw`
      UPDATE catalogue_languages AS l SET
        name = v.name,
        status = v.status::"CatalogueStatus",
        updated_at = ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(code text, name text, status text)
      WHERE l.code = v.code`;

  for (const rows of batches(writes.creates.exams))
    await tx.$executeRaw`
      INSERT INTO catalogue_exams (
        id, name, country_code, group_id, organisation, summary, about, covers, usual_months,
        status, sort_order, updated_by_id, created_at, updated_at
      )
      SELECT
        v.id, v.name, v.country_code, v.group_id, v.organisation, v.summary, v.about, v.covers,
        v.usual_months, v.status::"CatalogueStatus", v.sort_order, ${actorId}::uuid, ${now}, ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(
        id text, name text, country_code text, group_id text, organisation text, summary text,
        about text, covers text[], usual_months int[], status text, sort_order int
      )`;
  for (const rows of batches(writes.creates.professions))
    await tx.$executeRaw`
      INSERT INTO catalogue_professions (
        id, name, group_id, popular, status, sort_order, updated_by_id, created_at, updated_at
      )
      SELECT
        v.id, v.name, v.group_id, v.popular, v.status::"CatalogueStatus", v.sort_order,
        ${actorId}::uuid, ${now}, ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(
        id text, name text, group_id text, popular boolean, status text, sort_order int
      )`;
  for (const rows of batches(writes.creates.languages))
    await tx.$executeRaw`
      INSERT INTO catalogue_languages (code, name, status, sort_order, created_at, updated_at)
      SELECT v.code, v.name, v.status::"CatalogueStatus", v.sort_order, ${now}, ${now}
      FROM jsonb_to_recordset(${json(rows)}::jsonb) AS v(
        code text, name text, status text, sort_order int
      )`;
}
