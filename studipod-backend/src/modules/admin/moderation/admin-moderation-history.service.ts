import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { ModerationCasesService } from '../../moderation/moderation-cases.service';
import { ModerationEmails } from '../../moderation/moderation-emails';
import {
  MODERATION_AUDIT as AUDIT,
  MODERATION_RULES as RULES,
  appealNumber,
  caseNumber,
  fromDbEnum,
  toDbEnum,
  type AppealStatus,
} from '../../moderation/moderation.constants';
import { NotificationEvents } from '../../notifications/notification-events.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { caseNotFound, invalidState, notAllowed } from './admin-moderation.errors';
import { AdminModerationEffectsService } from './admin-moderation-effects.service';
import { AdminModerationQueueService } from './admin-moderation-queue.service';
import {
  ADMIN_SELECT,
  CASE_ROW_INCLUDE,
  DECISION_INCLUDE,
  PERSON_SELECT,
  adminPerson,
  adminRef,
  caseRow,
  decisionView,
  personSearch,
  type AdminPerson,
  type AdminRef,
  type AdminViewContext,
  type CaseRow,
  type DecisionView,
  type Paged,
} from './admin-moderation-views';
import type { AppealsQueryDto, DecisionsQueryDto } from './dto/admin-moderation.dto';

export interface HistorySummary {
  readonly decisions: number;
  readonly last7Days: number;
  /** Share of answered appeals that changed the decision (0 to 1). */
  readonly changedOnAppealRate: number;
  readonly appealsWaiting: number;
}

export interface HistoryDecision extends DecisionView {
  readonly case: { readonly id: string; readonly number: string };
  readonly person: AdminPerson;
}

export interface AppealRow {
  readonly id: string;
  readonly number: string;
  readonly createdAt: string;
  readonly person: AdminPerson;
  readonly decision: DecisionView;
  readonly case: { readonly id: string; readonly number: string };
  readonly message: string;
  readonly status: AppealStatus;
  readonly answeredBy: AdminRef | null;
  readonly answerNote: string | null;
  readonly answeredAt: string | null;
  readonly canAnswer: boolean;
}

export interface UserModerationView {
  readonly cases: CaseRow[];
  readonly decisions: DecisionView[];
  readonly restriction: { readonly until: string } | null;
  readonly blocksAgainst: number;
  readonly reportsSent: number;
}

const DECISION_ROW_INCLUDE = {
  ...DECISION_INCLUDE,
  case: { select: { id: true, number: true } },
  user: { select: PERSON_SELECT },
} as const satisfies Prisma.ModerationDecisionInclude;

const APPEAL_INCLUDE = {
  user: { select: PERSON_SELECT },
  answeredBy: { select: ADMIN_SELECT },
  decision: { include: { ...DECISION_INCLUDE, case: { select: { id: true, number: true } } } },
} as const satisfies Prisma.ModerationAppealInclude;

type AppealRecord = Prisma.ModerationAppealGetPayload<{ include: typeof APPEAL_INCLUDE }>;

/** Moderation › History (decisions and appeals) and the Moderation tab of a user's profile. */
@Injectable()
export class AdminModerationHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly queue: AdminModerationQueueService,
    private readonly effects: AdminModerationEffectsService,
    private readonly emails: ModerationEmails,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
  ) {}

  async summary(): Promise<HistorySummary> {
    const weekAgo = new Date(Date.now() - 7 * RULES.dayMs);
    const [decisions, last7Days, answered, changed, appealsWaiting] = await Promise.all([
      this.prisma.moderationDecision.count(),
      this.prisma.moderationDecision.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.moderationAppeal.count({ where: { status: { not: 'WAITING' } } }),
      this.prisma.moderationAppeal.count({ where: { status: 'CHANGED' } }),
      this.prisma.moderationAppeal.count({ where: { status: 'WAITING' } }),
    ]);
    return {
      decisions,
      last7Days,
      changedOnAppealRate: answered === 0 ? 0 : Math.round((changed / answered) * 1000) / 1000,
      appealsWaiting,
    };
  }

  async decisions(query: DecisionsQueryDto): Promise<Paged<HistoryDecision>> {
    const ctx = this.queue.context();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const and: Prisma.ModerationDecisionWhereInput[] = [];
    if (query.kind) {
      and.push({
        kind: toDbEnum(query.kind) as 'DISMISS' | 'WARN' | 'RESTRICT' | 'SUSPEND' | 'BLOCK',
      });
    }
    const search = await this.search(query.q);
    if (search) and.push({ OR: [{ user: search.person }, { case: search.case }] });
    const where: Prisma.ModerationDecisionWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.moderationDecision.count({ where }),
      this.prisma.moderationDecision.findMany({
        where,
        include: DECISION_ROW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map((row) => ({
        ...decisionView(row),
        case: { id: row.case.id, number: caseNumber(row.case.number) },
        person: adminPerson(row.user, ctx),
      })),
      page,
      pageSize,
      total,
    };
  }

  async appeals(
    admin: AuthenticatedAdministrator,
    query: AppealsQueryDto,
  ): Promise<Paged<AppealRow>> {
    const ctx = this.queue.context();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const and: Prisma.ModerationAppealWhereInput[] = [];
    if (query.status === 'waiting') and.push({ status: 'WAITING' });
    if (query.status === 'answered') and.push({ status: { not: 'WAITING' } });
    const search = await this.search(query.q);
    if (search) {
      const number = /^(?:apl-?)(\d{1,9})$/i.exec(query.q?.trim() ?? '')?.[1];
      and.push({
        OR: [
          { user: search.person },
          { decision: { case: search.case } },
          ...(number ? [{ number: Number(number) }] : []),
        ],
      });
    }
    const where: Prisma.ModerationAppealWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.moderationAppeal.count({ where }),
      this.prisma.moderationAppeal.findMany({
        where,
        include: APPEAL_INCLUDE,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map((row) => appealRow(row, admin, ctx)),
      page,
      pageSize,
      total,
    };
  }

  /** Keep or change. Someone other than the administrator who decided must answer. */
  async answer(
    admin: AuthenticatedAdministrator,
    appealId: string,
    body: { outcome: 'keep' | 'change'; note: string },
    context: RequestContext,
  ): Promise<AppealRow> {
    const appeal = isUuid(appealId)
      ? await this.prisma.moderationAppeal.findUnique({
          where: { id: appealId },
          include: APPEAL_INCLUDE,
        })
      : null;
    if (!appeal) throw caseNotFound('We couldn’t find this appeal.');
    if (appeal.status !== 'WAITING') throw invalidState('This appeal was already answered.');
    if (appeal.decision.decidedById === admin.id) {
      throw notAllowed('Someone who didn’t make the decision must answer the appeal.');
    }
    const now = new Date();
    const changed = body.outcome === 'change';
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.moderationAppeal.updateMany({
        where: { id: appeal.id, status: 'WAITING' },
        data: {
          status: changed ? 'CHANGED' : 'KEPT',
          answeredById: admin.id,
          answerNote: body.note,
          answeredAt: now,
        },
      });
      if (count === 0) throw invalidState('This appeal was already answered.');
      if (changed) await this.effects.reverse(tx, appeal.decision, admin, now);
      await tx.moderationCaseEvent.create({
        data: {
          caseId: appeal.decision.caseId,
          kind: 'APPEAL_ANSWERED',
          administratorId: admin.id,
          note: `${changed ? 'Changed' : 'Kept'}: ${body.note}`,
          createdAt: now,
        },
      });
    });
    await this.audit.record({
      action: AUDIT.appealAnswered,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        appealId: appeal.id,
        appeal: appealNumber(appeal.number),
        case: caseNumber(appeal.decision.case.number),
        userId: appeal.userId,
        outcome: body.outcome,
        note: body.note,
      },
    });
    this.emails.appealAnswered(appeal.user, changed);
    await this.events.appealAnswered(appeal.userId, {
      appealId: appeal.id,
      decisionId: appeal.decision.id,
      changedRestriction: changed,
    });
    const updated = await this.prisma.moderationAppeal.findUniqueOrThrow({
      where: { id: appeal.id },
      include: APPEAL_INCLUDE,
    });
    return appealRow(updated, admin, this.queue.context());
  }

  async userModeration(userId: string): Promise<UserModerationView> {
    const user = isUuid(userId)
      ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
      : null;
    if (!user) throw caseNotFound('We couldn’t find this user.');
    const ctx = this.queue.context();
    const [cases, decisions, restriction, blocksAgainst, reportsSent] = await Promise.all([
      this.prisma.moderationCase.findMany({
        where: { subjectId: user.id },
        include: CASE_ROW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: RULES.userRecent,
      }),
      this.prisma.moderationDecision.findMany({
        where: { userId: user.id },
        include: DECISION_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: RULES.userRecent,
      }),
      this.cases.activeRestriction(user.id, ctx.now),
      this.prisma.userBlock.count({ where: { blockedId: user.id } }),
      this.prisma.userReport.count({ where: { reporterId: user.id } }),
    ]);
    return {
      cases: cases.map((row) => caseRow(row, ctx)),
      decisions: decisions.map(decisionView),
      restriction: restriction ? { until: restriction.until.toISOString() } : null,
      blocksAgainst,
      reportsSent,
    };
  }

  private async search(q: string | undefined): Promise<{
    person: Prisma.UserWhereInput;
    case: Prisma.ModerationCaseWhereInput;
  } | null> {
    const term = q?.trim();
    if (!term) return null;
    const person = (await personSearch(this.prisma, term)) ?? {};
    const number = /^(?:rpt-?)?(\d{1,9})$/i.exec(term)?.[1];
    return {
      person,
      case: number ? { number: Number(number) } : { id: { in: [] } },
    };
  }
}

function appealRow(
  row: AppealRecord,
  admin: AuthenticatedAdministrator,
  ctx: AdminViewContext,
): AppealRow {
  return {
    id: row.id,
    number: appealNumber(row.number),
    createdAt: row.createdAt.toISOString(),
    person: adminPerson(row.user, ctx),
    decision: decisionView(row.decision),
    case: { id: row.decision.case.id, number: caseNumber(row.decision.case.number) },
    message: row.message,
    status: fromDbEnum<AppealStatus>(row.status),
    answeredBy: row.answeredBy ? adminRef(row.answeredBy) : null,
    answerNote: row.answerNote,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    canAnswer:
      row.status === 'WAITING' &&
      row.decision.decidedById !== admin.id &&
      admin.permissions.includes('moderation.manage'),
  };
}
