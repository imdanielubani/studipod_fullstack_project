import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { NotificationsProducer } from '../../../queues/producers/notifications.producer';
import { REPORT_REASONS, REASON_TO_DB } from '../../moderation/moderation.constants';
import {
  libraryOrder,
  libraryWhere,
  pageOf,
  pageView,
  type Page,
} from '../../resources/resource-library';
import {
  ResourceRecords,
  type ResourceDownloadView,
  type ResourceOptionsView,
} from '../../resources/resource-records.service';
import {
  ResourceUploadsService,
  type ResourceUploadView,
  type StartResourceUploadInput,
} from '../../resources/resource-uploads.service';
import {
  RESOURCE_SELECT,
  fullName,
  type ResourcePersonView,
  type ResourceRow,
  type ResourceView,
} from '../../resources/resource-views';
import { RESOURCE_AUDIT as AUDIT } from '../../resources/resources.constants';
import {
  alreadyResolved,
  invalidField,
  invalidState,
  resourceNotFound,
} from '../../resources/resources.errors';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import type { AdminResourceFilter, AdminResourceSource } from './dto/admin-resources.dto';

type Actor = { readonly id: string };

export interface AdminResourceRow extends ResourceView {
  readonly uniqueDownloaders: number;
  readonly openReports: number;
}

export interface AdminResourcePage extends Page<AdminResourceRow> {
  readonly counts: { all: number; live: number; removed: number; reported: number };
}

export interface AdminRef {
  readonly id: string;
  readonly fullName: string;
}

export interface AdminResourceReport {
  readonly id: string;
  readonly reason: string;
  readonly details: string | null;
  readonly status: 'open' | 'resolved';
  readonly reporter: ResourcePersonView;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
  readonly resolutionNote: string | null;
  readonly resolvedBy: AdminRef | null;
}

export interface AdminResourceDetail extends AdminResourceRow {
  readonly file: { readonly originalFileName: string; readonly contentType: string };
  readonly uploaderCard:
    (ResourcePersonView & { email: string; status: string; resourceCount: number }) | null;
  readonly addedBy: AdminRef | null;
  readonly removal: { removedAt: string; reason: string; removedBy: AdminRef | null } | null;
  readonly reports: readonly AdminResourceReport[];
}

export interface AdminDownloaderPage {
  readonly items: readonly {
    readonly user: ResourcePersonView;
    readonly downloads: number;
    readonly firstDownloadedAt: string;
    readonly lastDownloadedAt: string;
  }[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly totalDownloads: number;
}

export interface AdminResourcesQuery {
  readonly search?: string;
  readonly uploader?: string;
  readonly examId?: string;
  readonly categoryId?: string;
  readonly type?: 'pdf' | 'word' | 'powerpoint';
  readonly source?: AdminResourceSource;
  readonly status?: AdminResourceFilter;
  readonly sort?: 'newest' | 'downloads';
  readonly page?: number;
  readonly pageSize?: number;
}

export interface AdminNewResourceInput {
  readonly uploadId: string;
  readonly title: string;
  readonly description?: string;
  readonly examId?: string;
  readonly categoryId?: string;
  readonly topic?: string;
}

const DB_TO_REASON = Object.fromEntries(
  REPORT_REASONS.map((reason) => [REASON_TO_DB[reason], reason]),
) as Record<string, string>;

const STATUS_WHERE: Readonly<Record<AdminResourceFilter, Prisma.ResourceWhereInput>> = {
  all: {},
  live: { status: 'LIVE' },
  removed: { status: 'REMOVED' },
  reported: { reports: { some: { status: 'OPEN' } } },
};

const REF_SELECT = { id: true, firstName: true, lastName: true } as const;

const adminRef = (
  row: { id: string; firstName: string; lastName: string } | null,
): AdminRef | null => (row ? { id: row.id, fullName: fullName(row) } : null);

/**
 * Content › Resource library in the admin dashboard: every resource from the StudiPod team
 * and candidates, who downloaded each one, its reports, and the actions. Reading needs
 * resources.view; adding, editing, removing, restoring and resolving reports need
 * resources.manage and are audited. A StudiPod team resource tells the candidates whose My
 * exams include its exam (or any exam in its category), through the worker.
 */
@Injectable()
export class AdminResourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: ResourceRecords,
    private readonly uploads: ResourceUploadsService,
    private readonly audit: AuditLogService,
    private readonly producer: NotificationsProducer,
  ) {}

  options(): Promise<ResourceOptionsView> {
    return this.records.options(false);
  }

  async summary(): Promise<{ openReports: number }> {
    return { openReports: await this.prisma.resourceReport.count({ where: { status: 'OPEN' } }) };
  }

  async list(query: AdminResourcesQuery): Promise<AdminResourcePage> {
    const { page, pageSize } = pageOf(query.page, query.pageSize);
    const uploader = query.uploader?.trim();
    const filters: Prisma.ResourceWhereInput[] = [
      ...libraryWhere({
        search: query.search,
        examId: query.examId,
        categoryId: query.categoryId,
        kind: query.type,
        ...(query.source ? { source: query.source === 'admin' ? 'studipod' : 'community' } : {}),
      }),
      ...(uploader
        ? [
            {
              uploader: {
                OR: [
                  { firstName: { contains: uploader, mode: 'insensitive' as const } },
                  { lastName: { contains: uploader, mode: 'insensitive' as const } },
                  { email: { contains: uploader, mode: 'insensitive' as const } },
                ],
              },
            },
          ]
        : []),
    ];
    const where: Prisma.ResourceWhereInput = {
      AND: [...filters, STATUS_WHERE[query.status ?? 'all']],
    };
    const count = (status: AdminResourceFilter) =>
      this.prisma.resource.count({ where: { AND: [...filters, STATUS_WHERE[status]] } });
    const [rows, total, all, live, removed, reported] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        orderBy: libraryOrder(query.sort ?? 'newest'),
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: RESOURCE_SELECT,
      }),
      this.prisma.resource.count({ where }),
      count('all'),
      count('live'),
      count('removed'),
      count('reported'),
    ]);
    return {
      ...pageView(await this.rows(rows), page, pageSize, total),
      counts: { all, live, removed, reported },
    };
  }

  async detail(id: string): Promise<AdminResourceDetail> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const [extra, reports, [base], uploaderCount] = await Promise.all([
      this.prisma.resource.findUniqueOrThrow({
        where: { id },
        select: {
          originalFileName: true,
          contentType: true,
          removedAt: true,
          removedReason: true,
          addedBy: { select: REF_SELECT },
          removedBy: { select: REF_SELECT },
          uploader: { select: { email: true, status: true } },
        },
      }),
      this.prisma.resourceReport.findMany({
        where: { resourceId: id },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          resolvedAt: true,
          resolutionNote: true,
          reporter: { select: { id: true, firstName: true, lastName: true, photoKey: true } },
          resolvedBy: { select: REF_SELECT },
        },
      }),
      this.rows([row]),
      row.uploaderId ? this.prisma.resource.count({ where: { uploaderId: row.uploaderId } }) : 0,
    ]);
    const view = base as AdminResourceRow;
    return {
      ...view,
      file: { originalFileName: extra.originalFileName, contentType: extra.contentType },
      uploaderCard:
        view.uploader && extra.uploader
          ? {
              ...view.uploader,
              email: extra.uploader.email,
              status: extra.uploader.status.toLowerCase(),
              resourceCount: uploaderCount,
            }
          : null,
      addedBy: adminRef(extra.addedBy),
      removal: extra.removedAt
        ? {
            removedAt: extra.removedAt.toISOString(),
            reason: extra.removedReason ?? '',
            removedBy: adminRef(extra.removedBy),
          }
        : null,
      reports: reports.map((report) => ({
        id: report.id,
        reason: DB_TO_REASON[report.reason] ?? 'other',
        details: report.details,
        status: report.status === 'OPEN' ? 'open' : 'resolved',
        reporter: {
          id: report.reporter.id,
          fullName: fullName(report.reporter),
          photoUrl: this.records.photoUrl(report.reporter.photoKey),
        },
        createdAt: report.createdAt.toISOString(),
        resolvedAt: report.resolvedAt?.toISOString() ?? null,
        resolutionNote: report.resolutionNote,
        resolvedBy: adminRef(report.resolvedBy),
      })),
    };
  }

  /** The candidates who downloaded it, latest download first. */
  async downloaders(id: string, pageNumber?: number, size?: number): Promise<AdminDownloaderPage> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const { page, pageSize } = pageOf(pageNumber, size);
    const [rows, total] = await Promise.all([
      this.prisma.resourceDownloader.findMany({
        where: { resourceId: id },
        orderBy: [{ lastDownloadedAt: 'desc' }, { userId: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          downloads: true,
          firstDownloadedAt: true,
          lastDownloadedAt: true,
          user: { select: { id: true, firstName: true, lastName: true, photoKey: true } },
        },
      }),
      this.prisma.resourceDownloader.count({ where: { resourceId: id } }),
    ]);
    return {
      ...pageView(
        rows.map((item) => ({
          user: {
            id: item.user.id,
            fullName: fullName(item.user),
            photoUrl: this.records.photoUrl(item.user.photoKey),
          },
          downloads: item.downloads,
          firstDownloadedAt: item.firstDownloadedAt.toISOString(),
          lastDownloadedAt: item.lastDownloadedAt.toISOString(),
        })),
        page,
        pageSize,
        total,
      ),
      totalDownloads: row.downloadCount,
    };
  }

  startUpload(actor: Actor, input: StartResourceUploadInput): Promise<ResourceUploadView> {
    return this.uploads.start({ kind: 'admin', id: actor.id }, input);
  }

  /**
   * A StudiPod team resource. Audited; the worker then tells candidates with its exam (in
   * batches) without holding up this request.
   */
  async create(
    actor: Actor,
    input: AdminNewResourceInput,
    context: RequestContext,
  ): Promise<AdminResourceDetail> {
    const scope = await this.records.scope(input, false);
    const upload = await this.uploads.check({ kind: 'admin', id: actor.id }, input.uploadId);
    const created = await this.prisma.$transaction(async (tx) => {
      if (!(await this.uploads.claimIn(tx, upload.id))) {
        throw invalidState('This upload was used already.');
      }
      return tx.resource.create({
        data: {
          title: input.title.trim(),
          description: input.description?.trim() ?? '',
          ...scope,
          uploaderId: null,
          addedById: actor.id,
          fileKey: upload.fileKey,
          fileType: upload.fileType,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
          originalFileName: upload.fileName,
        },
        select: { id: true, title: true },
      });
    });
    await this.record(AUDIT.added, actor, context, {
      resourceId: created.id,
      title: created.title,
      examId: scope.examId,
      categoryId: scope.categoryId,
    });
    await this.producer.resourceFanout({ resourceId: created.id });
    return this.detail(created.id);
  }

  async update(
    actor: Actor,
    id: string,
    change: { readonly title?: string; readonly description?: string },
    context: RequestContext,
  ): Promise<AdminResourceDetail> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    if (change.title === undefined && change.description === undefined) {
      throw invalidField('title', 'isNotEmpty', 'Change the title or the description.');
    }
    await this.prisma.resource.update({
      where: { id },
      data: {
        ...(change.title === undefined ? {} : { title: change.title.trim() }),
        ...(change.description === undefined ? {} : { description: change.description.trim() }),
        editedAt: new Date(),
      },
    });
    await this.record(AUDIT.updated, actor, context, {
      resourceId: id,
      title: change.title?.trim() ?? row.title,
      ...(change.title !== undefined && change.title.trim() !== row.title
        ? { previousTitle: row.title }
        : {}),
    });
    return this.detail(id);
  }

  /** Hides it from candidates (the uploader still sees it, marked removed). Audited. */
  async remove(
    actor: Actor,
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<AdminResourceDetail> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const now = new Date();
    const { count } = await this.prisma.resource.updateMany({
      where: { id, status: 'LIVE' },
      data: { status: 'REMOVED', removedAt: now, removedById: actor.id, removedReason: reason },
    });
    if (count === 0) throw invalidState('This resource is already removed.');
    await this.record(AUDIT.removed, actor, context, { resourceId: id, title: row.title, reason });
    return this.detail(id);
  }

  async restore(
    actor: Actor,
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<AdminResourceDetail> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const { count } = await this.prisma.resource.updateMany({
      where: { id, status: 'REMOVED' },
      data: { status: 'LIVE', removedAt: null, removedById: null, removedReason: null },
    });
    if (count === 0) throw invalidState('This resource is live already.');
    await this.record(AUDIT.restored, actor, context, { resourceId: id, title: row.title, reason });
    return this.detail(id);
  }

  /** The administrator's own copy: not counted as a candidate download. */
  async download(id: string): Promise<ResourceDownloadView> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const file = await this.prisma.resource.findUniqueOrThrow({
      where: { id },
      select: { fileKey: true, contentType: true },
    });
    return this.records.downloadLink({ ...row, ...file }, null);
  }

  async resolveReport(
    actor: Actor,
    id: string,
    reportId: string,
    note: string,
    context: RequestContext,
  ): Promise<AdminResourceDetail> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    const report = await this.prisma.resourceReport.findFirst({
      where: { id: reportId, resourceId: id },
      select: { status: true },
    });
    if (!report) throw resourceNotFound();
    if (report.status !== 'OPEN') throw alreadyResolved();
    const { count } = await this.prisma.resourceReport.updateMany({
      where: { id: reportId, status: 'OPEN' },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date(),
        resolvedById: actor.id,
        resolutionNote: note,
      },
    });
    if (count === 0) throw alreadyResolved();
    await this.record(AUDIT.reportResolved, actor, context, {
      resourceId: id,
      reportId,
      title: row.title,
    });
    return this.detail(id);
  }

  private async rows(rows: readonly ResourceRow[]): Promise<AdminResourceRow[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [downloaders, reports] = await Promise.all([
      this.prisma.resourceDownloader.groupBy({
        by: ['resourceId'],
        where: { resourceId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.resourceReport.groupBy({
        by: ['resourceId'],
        where: { resourceId: { in: ids }, status: 'OPEN' },
        _count: { _all: true },
      }),
    ]);
    const unique = new Map(downloaders.map((item) => [item.resourceId, item._count._all]));
    const open = new Map(reports.map((item) => [item.resourceId, item._count._all]));
    return rows.map((row) => ({
      ...this.records.view(row),
      uniqueDownloaders: unique.get(row.id) ?? 0,
      openReports: open.get(row.id) ?? 0,
    }));
  }

  private record(
    action: string,
    actor: Actor,
    context: RequestContext,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      context,
      metadata,
    });
  }
}
