import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  MODERATION_RULES as RULES,
  caseNumber,
  fromDbEnum,
  type BlockContext,
  type BlockSource,
  type CaseReason,
  type DecisionKind,
  type ReportReason,
  type ReportSource,
  type TimelineKind,
} from '../../moderation/moderation.constants';
import { compareQueue } from '../../moderation/moderation-rules';
import { SUPER_ADMIN_ROLE } from '../permissions/permission-catalogue';
import { caseNotFound } from './admin-moderation.errors';
import {
  ADMIN_SELECT,
  CASE_ROW_INCLUDE,
  DECISION_INCLUDE,
  adminRef,
  caseRow,
  decisionView,
  personSearch,
  type AdminRef,
  type AdminViewContext,
  type CaseRow,
  type DecisionView,
  type Paged,
} from './admin-moderation-views';
import type { CasesQueryDto } from './dto/admin-moderation.dto';

const OPEN_DB = ['SUBMITTED', 'UNDER_REVIEW', 'ESCALATED', 'DECIDED'] as const;
const ACTIVE_DB = ['SUBMITTED', 'UNDER_REVIEW', 'ESCALATED'] as const;
/** The most open cases sorted in memory for the queue order. */
const QUEUE_LIMIT = 2000;
const EARLIER_CASES = 10;

export interface ModerationSummary {
  readonly open: number;
  readonly assignedToMe: number;
  readonly notAssigned: number;
  readonly overdue: number;
  readonly appealsWaiting: number;
}

export interface CasePage extends Paged<CaseRow> {
  readonly counts: { readonly all: number; readonly users: number; readonly messages: number };
}

export type Actor =
  | { readonly type: 'candidate'; readonly id: null; readonly fullName: null }
  | { readonly type: 'admin'; readonly id: string; readonly fullName: string }
  | { readonly type: 'system'; readonly id: null; readonly fullName: null };

export interface CaseBlockEntry {
  readonly id: string;
  readonly source: BlockSource;
  readonly context: BlockContext | null;
  /** The study group whose chat it happened in (context "groupChat"). */
  readonly group: { readonly id: string; readonly name: string } | null;
  /** Sent with a report ("Also block"): the report is on this case too. */
  readonly withReport: boolean;
  readonly createdAt: string;
  /** They unblocked since; the entry stays. */
  readonly unblockedAt: string | null;
}

export interface CaseDetail extends CaseRow {
  readonly reportersCount: number;
  /** Different people who blocked them on this case. Never who. */
  readonly blockersCount: number;
  readonly blocks: CaseBlockEntry[];
  /** When repeated blocks raised the case; null when they didn't. */
  readonly repeatedBlocksAt: string | null;
  readonly reports: {
    readonly id: string;
    readonly reason: ReportReason;
    readonly details: string | null;
    readonly source: ReportSource;
    readonly createdAt: string;
    /** The study group whose chat the reported messages came from; null otherwise. */
    readonly group: { readonly id: string; readonly name: string } | null;
  }[];
  readonly subjectStats: {
    readonly earlierReports: number;
    readonly sessions: number;
    readonly blockedBy: number;
    readonly lastActiveAt: string | null;
    readonly sessionsThisWeek: number;
    readonly hasBlocked: boolean;
  };
  readonly evidence: {
    readonly messages: {
      readonly count: number;
      readonly conversations: number;
      readonly from: string;
      readonly to: string;
    } | null;
    readonly earlierCases: {
      readonly id: string;
      readonly number: string;
      readonly reason: CaseReason;
      readonly outcome: 'dismissed' | Exclude<DecisionKind, 'dismiss'> | null;
      readonly closedAt: string | null;
      readonly closedBy: AdminRef | null;
    }[];
  };
  readonly escalation: {
    readonly reason: string;
    readonly at: string;
    readonly by: AdminRef | null;
    readonly sentBack: {
      readonly advice: string;
      readonly at: string;
      readonly by: AdminRef | null;
    } | null;
  } | null;
  readonly decision: DecisionView | null;
  readonly access: { readonly expiresAt: string } | null;
  readonly timeline: {
    readonly kind: TimelineKind;
    readonly at: string;
    readonly actor: Actor;
    readonly note: string | null;
  }[];
  readonly can: {
    readonly manage: boolean;
    readonly decide: boolean;
    readonly readMessages: boolean;
  };
}

export const isSuperAdmin = (admin: AuthenticatedAdministrator): boolean =>
  admin.roles.includes(SUPER_ADMIN_ROLE.key);

/** Moderation › Queue and the Case page. */
@Injectable()
export class AdminModerationQueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  context(now = new Date()): AdminViewContext {
    return { now, photoUrl: (key) => this.storage.publicUrlOrNull(key) };
  }

  async summary(admin: AuthenticatedAdministrator): Promise<ModerationSummary> {
    const now = new Date();
    const [open, assignedToMe, notAssigned, overdue, appealsWaiting] = await Promise.all([
      this.prisma.moderationCase.count({ where: { status: { in: [...OPEN_DB] } } }),
      this.prisma.moderationCase.count({
        where: { status: { in: [...OPEN_DB] }, assigneeId: admin.id },
      }),
      this.prisma.moderationCase.count({
        where: { status: { in: [...OPEN_DB] }, assigneeId: null },
      }),
      this.prisma.moderationCase.count({
        where: { status: { in: [...ACTIVE_DB] }, dueAt: { lt: now } },
      }),
      this.prisma.moderationAppeal.count({ where: { status: 'WAITING' } }),
    ]);
    return { open, assignedToMe, notAssigned, overdue, appealsWaiting };
  }

  async list(admin: AuthenticatedAdministrator, query: CasesQueryDto): Promise<CasePage> {
    const ctx = this.context();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const base = await this.listWhere(admin, query);
    const tabWhere = (tab: string | undefined): Prisma.ModerationCaseWhereInput => {
      if (tab === 'users') return { ...base, kind: 'USER' };
      if (tab === 'messages') return { ...base, kind: 'MESSAGES' };
      return base;
    };
    const where = tabWhere(query.tab);
    const [all, users, messages] = await Promise.all([
      this.prisma.moderationCase.count({ where: tabWhere('all') }),
      this.prisma.moderationCase.count({ where: tabWhere('users') }),
      this.prisma.moderationCase.count({ where: tabWhere('messages') }),
    ]);
    const total = query.tab === 'users' ? users : query.tab === 'messages' ? messages : all;
    let rows;
    if ((query.status ?? 'open') === 'closed') {
      rows = await this.prisma.moderationCase.findMany({
        where,
        include: CASE_ROW_INCLUDE,
        orderBy: [{ closedAt: 'desc' }, { number: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
    } else {
      const open = await this.prisma.moderationCase.findMany({
        where,
        include: CASE_ROW_INCLUDE,
        take: QUEUE_LIMIT,
      });
      const sorted = open
        .map((row) => ({
          row,
          status: fromDbEnum<CaseRow['status']>(row.status),
          severity: fromDbEnum<CaseRow['severity']>(row.severity),
          dueAt: row.dueAt,
          createdAt: row.createdAt,
        }))
        .sort(compareQueue(ctx.now));
      rows = sorted.slice((page - 1) * pageSize, page * pageSize).map((entry) => entry.row);
    }
    return {
      items: rows.map((row) => caseRow(row, ctx)),
      page,
      pageSize,
      total,
      counts: { all, users, messages },
    };
  }

  /** Active administrators who hold moderation.manage. */
  async assignees(): Promise<AdminRef[]> {
    const rows = await this.prisma.administrator.findMany({
      where: {
        status: 'ACTIVE',
        roles: {
          some: {
            role: { permissions: { some: { permission: { key: 'moderation.manage' } } } },
          },
        },
      },
      select: ADMIN_SELECT,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    return rows.map(adminRef);
  }

  async detail(admin: AuthenticatedAdministrator, id: string): Promise<CaseDetail> {
    if (!isUuid(id)) throw caseNotFound();
    const ctx = this.context();
    const row = await this.prisma.moderationCase.findUnique({
      where: { id },
      include: {
        ...CASE_ROW_INCLUDE,
        reports: {
          select: {
            id: true,
            reporterId: true,
            reason: true,
            details: true,
            source: true,
            createdAt: true,
            group: { select: { id: true, name: true } },
            messages: {
              select: { message: { select: { id: true, conversationId: true, createdAt: true } } },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        blockSignals: {
          select: {
            id: true,
            blockerId: true,
            source: true,
            context: true,
            withReport: true,
            createdAt: true,
            unblockedAt: true,
            group: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        events: {
          include: { administrator: { select: ADMIN_SELECT } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
        escalatedBy: { select: ADMIN_SELECT },
        sentBackBy: { select: ADMIN_SELECT },
        decision: { include: DECISION_INCLUDE },
        grants: {
          where: { administratorId: admin.id, endedAt: null, expiresAt: { gt: ctx.now } },
          orderBy: { expiresAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!row) throw caseNotFound();

    const reporterIds = [
      ...new Set(row.reports.flatMap((report) => (report.reporterId ? [report.reporterId] : []))),
    ];
    const [stats, earlier] = await Promise.all([
      this.subjectStats(row.subjectId, row.id, reporterIds, ctx.now),
      this.prisma.moderationCase.findMany({
        where: { subjectId: row.subjectId, id: { not: row.id } },
        include: { decision: { select: { kind: true } }, closedBy: { select: ADMIN_SELECT } },
        orderBy: { createdAt: 'desc' },
        take: EARLIER_CASES,
      }),
    ]);
    const base = caseRow(row, ctx);
    const manage = admin.permissions.includes('moderation.manage') && base.status !== 'closed';
    const grant = row.grants[0];
    return {
      ...base,
      reportersCount: reporterIds.length,
      blockersCount: new Set(row.blockSignals.map((block) => block.blockerId)).size,
      blocks: row.blockSignals.map((block) => ({
        id: block.id,
        source: fromDbEnum<BlockSource>(block.source),
        context: (block.context as BlockContext | null) ?? null,
        group: block.group ? { id: block.group.id, name: block.group.name } : null,
        withReport: block.withReport,
        createdAt: block.createdAt.toISOString(),
        unblockedAt: block.unblockedAt?.toISOString() ?? null,
      })),
      repeatedBlocksAt: row.repeatedBlocksAt?.toISOString() ?? null,
      reports: row.reports.map((report) => ({
        id: report.id,
        reason: fromDbEnum<ReportReason>(report.reason),
        details: report.details,
        source: report.source as ReportSource,
        createdAt: report.createdAt.toISOString(),
        group: report.group ? { id: report.group.id, name: report.group.name } : null,
      })),
      subjectStats: stats,
      evidence: {
        messages: base.kind === 'messages' ? messageEvidence(row.reports) : null,
        earlierCases: earlier.map((item) => ({
          id: item.id,
          number: caseNumber(item.number),
          reason: fromDbEnum<CaseReason>(item.reason),
          outcome: outcomeOf(item.decision?.kind ?? null),
          closedAt: item.closedAt?.toISOString() ?? null,
          closedBy: item.closedBy ? adminRef(item.closedBy) : null,
        })),
      },
      escalation:
        row.escalatedAt && row.escalationReason
          ? {
              reason: row.escalationReason,
              at: row.escalatedAt.toISOString(),
              by: row.escalatedBy ? adminRef(row.escalatedBy) : null,
              sentBack:
                row.sentBackAt && row.sentBackAdvice
                  ? {
                      advice: row.sentBackAdvice,
                      at: row.sentBackAt.toISOString(),
                      by: row.sentBackBy ? adminRef(row.sentBackBy) : null,
                    }
                  : null,
            }
          : null,
      decision: row.decision ? decisionView(row.decision) : null,
      access: grant ? { expiresAt: grant.expiresAt.toISOString() } : null,
      timeline: row.events.map((event) => ({
        kind: fromDbEnum<TimelineKind>(event.kind),
        at: event.createdAt.toISOString(),
        actor: actorOf(event),
        note: event.note,
      })),
      can: {
        manage,
        decide:
          manage && row.decision === null && (base.status !== 'escalated' || isSuperAdmin(admin)),
        readMessages: admin.permissions.includes('moderation.messages') && base.kind === 'messages',
      },
    };
  }

  private async listWhere(
    admin: AuthenticatedAdministrator,
    query: CasesQueryDto,
  ): Promise<Prisma.ModerationCaseWhereInput> {
    const and: Prisma.ModerationCaseWhereInput[] = [
      (query.status ?? 'open') === 'closed'
        ? { status: 'CLOSED' }
        : { status: { in: [...OPEN_DB] } },
    ];
    const handledBy = query.handledBy ?? 'anyone';
    if (handledBy === 'me') and.push({ assigneeId: admin.id });
    else if (handledBy === 'none') and.push({ assigneeId: null });
    else if (handledBy !== 'anyone') and.push({ assigneeId: handledBy });
    const q = query.q?.trim();
    if (q) {
      const number = /^(?:rpt-?)?(\d{1,9})$/i.exec(q)?.[1];
      const person = await personSearch(this.prisma, q);
      const or: Prisma.ModerationCaseWhereInput[] = [];
      if (number) or.push({ number: Number(number) });
      if (person) or.push({ subject: person });
      and.push({ OR: or });
    }
    return { AND: and };
  }

  private async subjectStats(
    subjectId: string,
    caseId: string,
    reporterIds: readonly string[],
    now: Date,
  ): Promise<CaseDetail['subjectStats']> {
    const weekAgo = new Date(now.getTime() - 7 * RULES.dayMs);
    const [earlierReports, sessions, blockedBy, user, sessionsThisWeek, hasBlocked] =
      await Promise.all([
        this.prisma.userReport.count({
          where: { reportedId: subjectId, OR: [{ caseId: null }, { caseId: { not: caseId } }] },
        }),
        this.prisma.studySessionParticipant.count({
          where: { userId: subjectId, session: { status: 'COMPLETED' } },
        }),
        this.prisma.userBlock.count({ where: { blockedId: subjectId } }),
        this.prisma.user.findUnique({ where: { id: subjectId }, select: { lastActiveAt: true } }),
        this.prisma.studySessionParticipant.count({
          where: {
            userId: subjectId,
            session: { startsAt: { gte: weekAgo, lte: now }, status: { not: 'CANCELLED' } },
          },
        }),
        reporterIds.length === 0
          ? Promise.resolve(0)
          : this.prisma.userBlock.count({
              where: { blockerId: subjectId, blockedId: { in: [...reporterIds] } },
            }),
      ]);
    return {
      earlierReports,
      sessions,
      blockedBy,
      lastActiveAt: user?.lastActiveAt?.toISOString() ?? null,
      sessionsThisWeek,
      hasBlocked: hasBlocked > 0,
    };
  }
}

function actorOf(event: {
  byCandidate: boolean;
  administrator: { id: string; firstName: string; lastName: string } | null;
}): Actor {
  if (event.administrator) {
    const ref = adminRef(event.administrator);
    return { type: 'admin', id: ref.id, fullName: ref.fullName };
  }
  if (event.byCandidate) return { type: 'candidate', id: null, fullName: null };
  return { type: 'system', id: null, fullName: null };
}

function outcomeOf(kind: string | null): CaseDetail['evidence']['earlierCases'][number]['outcome'] {
  if (!kind) return null;
  const value = fromDbEnum<DecisionKind>(kind);
  return value === 'dismiss' ? 'dismissed' : value;
}

function messageEvidence(
  reports: readonly {
    messages: readonly { message: { id: string; conversationId: string; createdAt: Date } }[];
  }[],
): CaseDetail['evidence']['messages'] {
  const messages = new Map<string, { conversationId: string; createdAt: Date }>();
  for (const report of reports) {
    for (const { message } of report.messages) messages.set(message.id, message);
  }
  if (messages.size === 0) return null;
  const times = [...messages.values()].map((m) => m.createdAt.getTime());
  return {
    count: messages.size,
    conversations: new Set([...messages.values()].map((m) => m.conversationId)).size,
    from: new Date(Math.min(...times)).toISOString(),
    to: new Date(Math.max(...times)).toISOString(),
  };
}
