import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import {
  CatalogueImportList,
  CatalogueStatus,
  Prisma,
} from '../../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../../authentication/admin/admin-session.service';
import { CatalogueStore } from '../../../catalogue/catalogue-store.service';
import { COUNTRY_CODES } from '../../../catalogue/countries';
import { AuditLogService, AuditOutcome } from '../../audit-logs/audit-log.service';
import {
  checkRows,
  IMPORT_COLUMNS,
  type CheckedRow,
  type ImportCatalogue,
  type ImportListKey,
} from './catalogue-import-rules';
import { planWrites, writeImport, type NextOrders } from './catalogue-import-writes';
import type { ImportBody } from './dto/import-body.pipe';

export interface SkippedRowView {
  row: number;
  values: string[];
  note: string;
  display: { item: string; detail: string; flag: string };
}
/** One import without its skipped rows, which are read a page at a time (skippedPage). */
export interface ImportView {
  id: string;
  fileName: string;
  list: ImportListKey;
  importedAt: string;
  by: { id: string | null; name: string };
  added: number;
  updated: number;
  unchanged: number;
  columns: string[];
  skippedCount: number;
}
export interface SkippedPageView {
  items: SkippedRowView[];
  total: number;
  page: number;
  pageSize: number;
}

/** Imports listed: the last 12 months, newest first. */
export const IMPORT_HISTORY_MONTHS = 12;
export const IMPORT_HISTORY_LIMIT = 25;
/** Skipped rows read from the database at a time for the CSV download. */
export const SKIPPED_EXPORT_CHUNK = 2_000;
/**
 * A 50,000-row import takes a few seconds (see the catalogue imports e2e test); the limit
 * leaves plenty of room for a slower database or a busy moment.
 */
export const TRANSACTION_TIMEOUT_MS = 120_000;
const AUDIT_IMPORTED = 'catalogue.import.completed';

const TO_DB: Record<ImportListKey, CatalogueImportList> = {
  exams: CatalogueImportList.EXAMS,
  professions: CatalogueImportList.PROFESSIONS,
  languages: CatalogueImportList.LANGUAGES,
};
/** Everything an import's summary shows: never the `skipped` JSON, which can be tens of MB. */
const SUMMARY_SELECT = {
  id: true,
  list: true,
  fileName: true,
  columns: true,
  added: true,
  updated: true,
  unchanged: true,
  skippedCount: true,
  createdAt: true,
  administrator: { select: { id: true, firstName: true, lastName: true } },
} as const satisfies Prisma.CatalogueImportSelect;
type ImportSummaryRow = Prisma.CatalogueImportGetPayload<{ select: typeof SUMMARY_SELECT }>;

const FROM_DB: Record<CatalogueImportList, ImportListKey> = {
  EXAMS: 'exams',
  PROFESSIONS: 'professions',
  LANGUAGES: 'languages',
};
export const importNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: 'CATALOGUE_IMPORT_NOT_FOUND',
    message: 'That import isn’t in the history any more.',
  });
export const importConflict = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: 'CATALOGUE_IMPORT_CONFLICT',
    message:
      'The list changed while importing, so nothing was imported. Choose the file again to check it.',
  });

/** CSV imports into the catalogue: every row is checked again here, then all changes are saved together. */
@Injectable()
export class AdminCatalogueImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly audit: AuditLogService,
  ) {}

  async list(): Promise<ImportView[]> {
    const rows = await this.prisma.catalogueImport.findMany({
      where: { createdAt: { gte: historyStart() } },
      select: SUMMARY_SELECT,
      orderBy: { createdAt: 'desc' },
      take: IMPORT_HISTORY_LIMIT,
    });
    return rows.map((r) => this.view(r));
  }

  /** One page of an import's skipped rows, sliced out of the JSON by the database. */
  async skippedPage(id: string, page: number, pageSize: number): Promise<SkippedPageView> {
    const found = await this.findInHistory(id);
    const from = (page - 1) * pageSize;
    const items =
      from < found.skippedCount ? await this.skippedSlice(id, from, from + pageSize - 1) : [];
    return { items, total: found.skippedCount, page, pageSize };
  }

  /**
   * The import's file name and columns, and its skipped rows read a chunk at a time, so
   * a download of 50,000 rows never holds them all in memory. Throws 404 before any rows.
   */
  async skippedForExport(id: string): Promise<{
    fileName: string;
    columns: string[];
    rows: AsyncIterable<SkippedRowView[]>;
  }> {
    const found = await this.findInHistory(id);
    const read = (from: number) => this.skippedSlice(id, from, from + SKIPPED_EXPORT_CHUNK - 1);
    async function* chunks(): AsyncGenerator<SkippedRowView[]> {
      for (let from = 0; from < found.skippedCount; from += SKIPPED_EXPORT_CHUNK) {
        yield await read(from);
      }
    }
    return { fileName: found.fileName, columns: found.columns, rows: chunks() };
  }

  private async findInHistory(
    id: string,
  ): Promise<{ fileName: string; columns: string[]; skippedCount: number }> {
    const found = await this.prisma.catalogueImport.findFirst({
      where: { id, createdAt: { gte: historyStart() } },
      select: { fileName: true, columns: true, skippedCount: true },
    });
    if (!found) throw importNotFound();
    return found;
  }

  /** Skipped rows `from`..`to` (0-based, inclusive); past the end gives fewer or none. */
  private async skippedSlice(id: string, from: number, to: number): Promise<SkippedRowView[]> {
    const rows = await this.prisma.$queryRaw<{ rows: unknown }[]>`
      SELECT jsonb_path_query_array(skipped, format('$[%s to %s]', ${from}::int, ${to}::int)::jsonpath) AS rows
      FROM catalogue_imports WHERE id = ${id}::uuid`;
    const slice = rows[0]?.rows;
    return Array.isArray(slice) ? (slice as SkippedRowView[]) : [];
  }

  async run(
    input: ImportBody,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<ImportView> {
    const list = input.list;
    const rows = [...input.rows].sort((a, b) => a.row - b.row);
    let saved: ImportSummaryRow;
    try {
      saved = await this.prisma.$transaction(
        async (tx) => {
          const data = await this.catalogue(tx);
          const checked = checkRows(list, rows, data);
          await this.apply(tx, checked, data, actor.id);
          const skipped = checked.filter((r) => r.outcome === 'skipped');
          const counts = countOutcomes(checked);
          return tx.catalogueImport.create({
            data: {
              list: TO_DB[list],
              fileName: input.fileName,
              columns: [...IMPORT_COLUMNS[list]],
              added: counts.new,
              updated: counts.update,
              unchanged: counts.unchanged,
              skippedCount: skipped.length,
              skipped: skipped.map((r) => ({
                row: r.row,
                values: [...r.values],
                note: r.note ?? '',
                display: { item: r.display.item, detail: r.display.detail, flag: r.display.flag },
              })),
              administratorId: actor.id,
            },
            select: SUMMARY_SELECT,
          });
        },
        {
          timeout: TRANSACTION_TIMEOUT_MS,
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' || error.code === 'P2034')
      ) {
        throw importConflict();
      }
      throw error;
    }
    this.store.invalidate();
    await this.audit.record({
      action: AUDIT_IMPORTED,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: {
        importId: saved.id,
        list,
        fileName: saved.fileName,
        added: saved.added,
        updated: saved.updated,
        unchanged: saved.unchanged,
        skipped: saved.skippedCount,
      },
    });
    return this.view(saved);
  }

  private async catalogue(tx: Prisma.TransactionClient): Promise<ImportCatalogue> {
    const [exams, professions, groups, languages] = await Promise.all([
      tx.catalogueExam.findMany({
        select: {
          id: true,
          name: true,
          countryCode: true,
          status: true,
          groupId: true,
          organisation: true,
          summary: true,
          about: true,
          covers: true,
          usualMonths: true,
        },
      }),
      tx.catalogueProfession.findMany({ include: { group: { select: { name: true } } } }),
      tx.catalogueProfessionGroup.findMany({ select: { id: true, name: true } }),
      tx.catalogueLanguage.findMany({ select: { code: true, name: true, status: true } }),
    ]);
    const live = (s: CatalogueStatus): boolean => s === CatalogueStatus.LIVE;
    return {
      exams: exams.map((e) => ({
        id: e.id,
        name: e.name,
        countryCode: e.countryCode,
        live: live(e.status),
        groupId: e.groupId,
        organisation: e.organisation,
        summary: e.summary,
        about: e.about,
        covers: e.covers,
        usualMonths: e.usualMonths,
      })),
      countryCodes: new Set<string>(COUNTRY_CODES),
      professions: professions.map((p) => ({
        id: p.id,
        name: p.name,
        groupId: p.groupId,
        groupName: p.group.name,
        popular: p.popular,
        live: live(p.status),
      })),
      groups,
      languages: languages.map((l) => ({ code: l.code, name: l.name, live: live(l.status) })),
    };
  }

  /** Writes the new and changed rows in batches; ids and sort orders follow the file's order. */
  private async apply(
    tx: Prisma.TransactionClient,
    checked: readonly CheckedRow[],
    data: ImportCatalogue,
    actorId: string,
  ): Promise<void> {
    const changes = checked.flatMap((r) =>
      r.change && (r.outcome === 'new' || r.outcome === 'update') ? [r.change] : [],
    );
    if (changes.length === 0) return;
    const writes = planWrites(changes, data, await this.nextOrders(tx));
    await writeImport(tx, writes, actorId);
  }

  private async nextOrders(tx: Prisma.TransactionClient): Promise<NextOrders> {
    const [e, p, l] = await Promise.all([
      tx.catalogueExam.aggregate({ _max: { sortOrder: true } }),
      tx.catalogueProfession.aggregate({ _max: { sortOrder: true } }),
      tx.catalogueLanguage.aggregate({ _max: { sortOrder: true } }),
    ]);
    return {
      exams: e._max.sortOrder ?? 0,
      professions: p._max.sortOrder ?? 0,
      languages: l._max.sortOrder ?? 0,
    };
  }

  private view(r: ImportSummaryRow): ImportView {
    return {
      id: r.id,
      fileName: r.fileName,
      list: FROM_DB[r.list],
      importedAt: r.createdAt.toISOString(),
      by: r.administrator
        ? {
            id: r.administrator.id,
            name: `${r.administrator.firstName} ${r.administrator.lastName}`.trim(),
          }
        : { id: null, name: 'A former administrator' },
      added: r.added,
      updated: r.updated,
      unchanged: r.unchanged,
      columns: r.columns,
      skippedCount: r.skippedCount,
    };
  }
}

/** The oldest import the history keeps. */
function historyStart(): Date {
  const since = new Date();
  since.setMonth(since.getMonth() - IMPORT_HISTORY_MONTHS);
  return since;
}

/** How many rows of each outcome, in one pass. */
function countOutcomes(checked: readonly CheckedRow[]): Record<CheckedRow['outcome'], number> {
  const counts = { new: 0, update: 0, unchanged: 0, skipped: 0 };
  for (const row of checked) counts[row.outcome] += 1;
  return counts;
}
