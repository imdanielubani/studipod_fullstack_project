import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import {
  CatalogueImportList,
  CatalogueStatus,
  Prisma,
  type CatalogueImport,
} from '../../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../../authentication/admin/admin-session.service';
import { CatalogueStore } from '../../../catalogue/catalogue-store.service';
import { COUNTRY_CODES } from '../../../catalogue/countries';
import { AuditLogService, AuditOutcome } from '../../audit-logs/audit-log.service';
import { slugify } from '../admin-catalogue.constants';
import {
  checkRows,
  IMPORT_COLUMNS,
  type CheckedRow,
  type ImportCatalogue,
  type ImportListKey,
  type RowChange,
} from './catalogue-import-rules';
import type { AdminRunImportDto } from './dto/admin-catalogue-import.dto';

export interface SkippedRowView {
  row: number;
  values: string[];
  note: string;
  display: { item: string; detail: string; flag: string };
}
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
  skipped: SkippedRowView[];
}

/** Imports listed: the last 12 months, newest first. */
export const IMPORT_HISTORY_MONTHS = 12;
export const IMPORT_HISTORY_LIMIT = 25;
const TRANSACTION_TIMEOUT_MS = 60_000;
const AUDIT_IMPORTED = 'catalogue.import.completed';

const TO_DB: Record<ImportListKey, CatalogueImportList> = {
  exams: CatalogueImportList.EXAMS,
  professions: CatalogueImportList.PROFESSIONS,
  languages: CatalogueImportList.LANGUAGES,
};
const FROM_DB: Record<CatalogueImportList, ImportListKey> = {
  EXAMS: 'exams',
  PROFESSIONS: 'professions',
  LANGUAGES: 'languages',
};
const status = (live: boolean): CatalogueStatus =>
  live ? CatalogueStatus.LIVE : CatalogueStatus.HIDDEN;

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
    const since = new Date();
    since.setMonth(since.getMonth() - IMPORT_HISTORY_MONTHS);
    const rows = await this.prisma.catalogueImport.findMany({
      where: { createdAt: { gte: since } },
      include: { administrator: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: IMPORT_HISTORY_LIMIT,
    });
    return rows.map((r) => this.view(r));
  }

  async run(
    input: AdminRunImportDto,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<ImportView> {
    const list = input.list;
    const rows = [...input.rows].sort((a, b) => a.row - b.row);
    let saved: CatalogueImport & {
      administrator: { id: string; firstName: string; lastName: string } | null;
    };
    try {
      saved = await this.prisma.$transaction(
        async (tx) => {
          const checked = checkRows(list, rows, await this.catalogue(tx));
          await this.apply(tx, checked, actor.id);
          const skipped = checked.filter((r) => r.outcome === 'skipped');
          return tx.catalogueImport.create({
            data: {
              list: TO_DB[list],
              fileName: input.fileName,
              columns: [...IMPORT_COLUMNS[list]],
              added: checked.filter((r) => r.outcome === 'new').length,
              updated: checked.filter((r) => r.outcome === 'update').length,
              unchanged: checked.filter((r) => r.outcome === 'unchanged').length,
              skippedCount: skipped.length,
              skipped: skipped.map((r) => ({
                row: r.row,
                values: [...r.values],
                note: r.note ?? '',
                display: { item: r.display.item, detail: r.display.detail, flag: r.display.flag },
              })),
              administratorId: actor.id,
            },
            include: { administrator: { select: { id: true, firstName: true, lastName: true } } },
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

  private async apply(
    tx: Prisma.TransactionClient,
    checked: readonly CheckedRow[],
    actorId: string,
  ): Promise<void> {
    const changes = checked.flatMap((r) =>
      r.change && (r.outcome === 'new' || r.outcome === 'update') ? [r.change] : [],
    );
    if (changes.length === 0) return;
    const ids = await this.takenIds(tx);
    const order = await this.nextOrders(tx);
    for (const change of changes) await this.applyOne(tx, change, actorId, ids, order);
  }

  private async applyOne(
    tx: Prisma.TransactionClient,
    change: RowChange,
    actorId: string,
    ids: { exams: Set<string>; professions: Set<string> },
    order: { exams: number; professions: number; languages: number },
  ): Promise<void> {
    if (change.list === 'exams') {
      const { id: existingId, name, countryCode, live } = change;
      // Undefined fields are left as they are.
      const { groupId, organisation, summary, about, covers, usualMonths } = change;
      const fields = { groupId, organisation, summary, about, covers, usualMonths };
      if (existingId) {
        await tx.catalogueExam.update({
          where: { id: existingId },
          data: {
            ...fields,
            ...(live === undefined ? {} : { status: status(live) }),
            updatedById: actorId,
          },
        });
        return;
      }
      const id = freeId(`${countryCode.toLowerCase()}-${slugify(name)}`, ids.exams);
      await tx.catalogueExam.create({
        data: {
          ...fields,
          id,
          name,
          countryCode,
          status: status(live ?? true),
          sortOrder: ++order.exams,
          updatedById: actorId,
        },
      });
      return;
    }
    if (change.list === 'professions') {
      const data = {
        groupId: change.groupId,
        popular: change.popular,
        status: status(change.live),
        updatedById: actorId,
      };
      if (change.id) {
        await tx.catalogueProfession.update({ where: { id: change.id }, data });
        return;
      }
      const id = freeId(slugify(change.name), ids.professions);
      await tx.catalogueProfession.create({
        data: { ...data, id, name: change.name, sortOrder: ++order.professions },
      });
      return;
    }
    if (change.exists) {
      await tx.catalogueLanguage.update({
        where: { code: change.code },
        data: { name: change.name, status: status(change.live) },
      });
      return;
    }
    await tx.catalogueLanguage.create({
      data: {
        code: change.code,
        name: change.name,
        status: status(change.live),
        sortOrder: ++order.languages,
      },
    });
  }

  private async takenIds(
    tx: Prisma.TransactionClient,
  ): Promise<{ exams: Set<string>; professions: Set<string> }> {
    const [exams, professions] = await Promise.all([
      tx.catalogueExam.findMany({ select: { id: true } }),
      tx.catalogueProfession.findMany({ select: { id: true } }),
    ]);
    return {
      exams: new Set(exams.map((e) => e.id)),
      professions: new Set(professions.map((p) => p.id)),
    };
  }

  private async nextOrders(
    tx: Prisma.TransactionClient,
  ): Promise<{ exams: number; professions: number; languages: number }> {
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

  private view(
    r: CatalogueImport & {
      administrator: { id: string; firstName: string; lastName: string } | null;
    },
  ): ImportView {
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
      skipped: Array.isArray(r.skipped) ? (r.skipped as unknown as SkippedRowView[]) : [],
    };
  }
}

/** `base`, or `base-2`, `base-3`… when taken; the new id is reserved for the rest of the import. */
function freeId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
}
