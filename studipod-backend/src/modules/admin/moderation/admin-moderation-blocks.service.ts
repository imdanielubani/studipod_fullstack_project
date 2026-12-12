import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { ModerationCasesService } from '../../moderation/moderation-cases.service';
import {
  MODERATION_AUDIT as AUDIT,
  MODERATION_RULES as RULES,
  caseNumber,
  type ReportReason,
} from '../../moderation/moderation.constants';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { caseNotFound } from './admin-moderation.errors';
import { AdminModerationQueueService } from './admin-moderation-queue.service';
import {
  CASE_ROW_INCLUDE,
  PERSON_SELECT,
  adminPerson,
  caseRow,
  personSearch,
  type AdminPerson,
  type CaseRow,
  type Paged,
} from './admin-moderation-views';
import type { BlocksQueryDto } from './dto/admin-moderation.dto';

const OPEN_DB = ['SUBMITTED', 'UNDER_REVIEW', 'ESCALATED', 'DECIDED'] as const;

export interface BlocksSummary {
  readonly total: number;
  readonly last7Days: number;
  readonly blockedBy3OrMore: number;
}

export interface SeveralRow {
  readonly person: AdminPerson;
  readonly blockedBy: number;
  readonly last30Days: number;
  readonly reports: { readonly open: number; readonly closed: number };
  readonly latestBlockAt: string;
  readonly openCaseId: string | null;
}

export interface BlockRow {
  readonly blocker: AdminPerson;
  readonly blocked: AdminPerson;
  readonly source: string;
  readonly createdAt: string;
  readonly openCaseId: string | null;
}

/** Moderation › Blocks: who is blocked most, every block, and opening a report from one. */
@Injectable()
export class AdminModerationBlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly cases: ModerationCasesService,
    private readonly queue: AdminModerationQueueService,
  ) {}

  async summary(): Promise<BlocksSummary> {
    const weekAgo = new Date(Date.now() - 7 * RULES.dayMs);
    const [total, last7Days, several] = await Promise.all([
      this.prisma.userBlock.count(),
      this.prisma.userBlock.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) AS count FROM (
          SELECT blocked_id FROM user_blocks GROUP BY blocked_id HAVING count(*) >= ${RULES.severalBlocks}
        ) several`,
    ]);
    return { total, last7Days, blockedBy3OrMore: Number(several[0]?.count ?? 0) };
  }

  async several(query: BlocksQueryDto): Promise<Paged<SeveralRow>> {
    const ctx = this.queue.context();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const person = await personSearch(this.prisma, query.q);
    const groups = await this.prisma.userBlock.groupBy({
      by: ['blockedId'],
      where: person ? { blocked: person } : {},
      _count: { _all: true },
      _max: { createdAt: true },
      having: { blockedId: { _count: { gte: RULES.severalBlocks } } },
    });
    const sorted = [...groups].sort(
      (a, b) =>
        b._count._all - a._count._all ||
        (b._max.createdAt?.getTime() ?? 0) - (a._max.createdAt?.getTime() ?? 0),
    );
    const slice = sorted.slice((page - 1) * pageSize, page * pageSize);
    const ids = slice.map((group) => group.blockedId);
    const monthAgo = new Date(ctx.now.getTime() - 30 * RULES.dayMs);
    const [people, recent, reports, openCases] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: PERSON_SELECT }),
      this.prisma.userBlock.groupBy({
        by: ['blockedId'],
        where: { blockedId: { in: ids }, createdAt: { gte: monthAgo } },
        _count: { _all: true },
      }),
      this.prisma.userReport.groupBy({
        by: ['reportedId', 'status'],
        where: { reportedId: { in: ids } },
        _count: { _all: true },
      }),
      this.openCases(ids),
    ]);
    const personOf = new Map(people.map((p) => [p.id, p]));
    const recentOf = new Map(recent.map((r) => [r.blockedId, r._count._all]));
    const items = slice.flatMap((group) => {
      const record = personOf.get(group.blockedId);
      if (!record) return [];
      const mine = reports.filter((r) => r.reportedId === group.blockedId);
      const open = mine.filter((r) => r.status === 'OPEN').reduce((n, r) => n + r._count._all, 0);
      const closed = mine.filter((r) => r.status !== 'OPEN').reduce((n, r) => n + r._count._all, 0);
      return [
        {
          person: adminPerson(record, ctx),
          blockedBy: group._count._all,
          last30Days: recentOf.get(group.blockedId) ?? 0,
          reports: { open, closed },
          latestBlockAt: (group._max.createdAt ?? ctx.now).toISOString(),
          openCaseId: openCases.get(group.blockedId) ?? null,
        },
      ];
    });
    return { items, page, pageSize, total: sorted.length };
  }

  async all(query: BlocksQueryDto): Promise<Paged<BlockRow>> {
    const ctx = this.queue.context();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const person = await personSearch(this.prisma, query.q);
    const where: Prisma.UserBlockWhereInput = person
      ? { OR: [{ blocker: person }, { blocked: person }] }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.userBlock.count({ where }),
      this.prisma.userBlock.findMany({
        where,
        include: { blocker: { select: PERSON_SELECT }, blocked: { select: PERSON_SELECT } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const openCases = await this.openCases([...new Set(rows.map((row) => row.blockedId))]);
    return {
      items: rows.map((row) => ({
        blocker: adminPerson(row.blocker, ctx),
        blocked: adminPerson(row.blocked, ctx),
        source: row.source.toLowerCase(),
        createdAt: row.createdAt.toISOString(),
        openCaseId: openCases.get(row.blockedId) ?? null,
      })),
      page,
      pageSize,
      total,
    };
  }

  /** Opens a report (source "admin"), or adds to the person's open user case. */
  async report(
    admin: AuthenticatedAdministrator,
    body: { userId: string; reasonCategory: ReportReason; details: string },
    context: RequestContext,
  ): Promise<CaseRow> {
    const user = isUuid(body.userId)
      ? await this.prisma.user.findUnique({ where: { id: body.userId }, select: { id: true } })
      : null;
    if (!user) throw caseNotFound('We couldn’t find this user.');
    const caseId = await this.prisma.$transaction((tx) =>
      this.cases.fileAdminReport(tx, {
        administratorId: admin.id,
        userId: user.id,
        reason: body.reasonCategory,
        details: body.details,
      }),
    );
    const row = await this.prisma.moderationCase.findUniqueOrThrow({
      where: { id: caseId },
      include: CASE_ROW_INCLUDE,
    });
    await this.audit.record({
      action: AUDIT.reportOpened,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        caseId,
        case: caseNumber(row.number),
        userId: user.id,
        reasonCategory: body.reasonCategory,
        details: body.details,
      },
    });
    return caseRow(row, this.queue.context());
  }

  /** The newest open case about each person. */
  private async openCases(userIds: readonly string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.prisma.moderationCase.findMany({
      where: { subjectId: { in: [...userIds] }, status: { in: [...OPEN_DB] } },
      select: { id: true, subjectId: true },
      orderBy: { createdAt: 'desc' },
    });
    const out = new Map<string, string>();
    for (const row of rows) if (!out.has(row.subjectId)) out.set(row.subjectId, row.id);
    return out;
  }
}
