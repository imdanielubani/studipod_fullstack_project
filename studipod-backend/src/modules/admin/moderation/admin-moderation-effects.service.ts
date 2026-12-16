import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma, UserStatus, type ModerationCase } from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { removeFromOpenSessionsIn } from '../../bookings/session-cancellation';
import { AppealTokens } from '../../moderation/appeal-tokens';
import { ModerationEmails } from '../../moderation/moderation-emails';
import {
  MODERATION_AUDIT as AUDIT,
  REASON_TO_DB,
  caseNumber,
  fromDbEnum,
  toDbEnum,
  type DecisionKind,
  type ReportReason,
} from '../../moderation/moderation.constants';
import { appealBy, restrictionEnd } from '../../moderation/moderation-rules';
import { forgetPushOfEndedSessions } from '../../push-notifications/session-push-subscriptions';
import { NotificationEvents } from '../../notifications/notification-events.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { alreadyDecided, invalidState } from './admin-moderation.errors';

export interface DecisionInput {
  readonly kind: DecisionKind;
  readonly reasonCategory: ReportReason;
  readonly note: string;
  readonly days: number | null;
}

/** The account-status reason the Users pages show for a Moderation suspension or block. */
const USER_RESTRICTION_REASON: Record<ReportReason, string> = {
  harassment: 'harassment',
  offensive: 'hate-or-abuse',
  spam: 'spam',
  fake: 'fake-account',
  noShow: 'other',
  other: 'other',
};

/** Which account statuses each decision can start from. */
export const DECISION_ALLOWED_FROM: Partial<Record<DecisionKind, readonly UserStatus[]>> = {
  suspend: [UserStatus.ACTIVE],
  block: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
};

const DB_KIND = (kind: DecisionKind) =>
  toDbEnum(kind) as 'DISMISS' | 'WARN' | 'RESTRICT' | 'SUSPEND' | 'BLOCK';

/**
 * What a Moderation decision does: the notice and its emails, a messaging restriction,
 * suspending or blocking the account, and undoing it when an appeal changes the decision.
 */
interface SessionsRemoved {
  readonly cancelledIds: string[];
  readonly leftIds: string[];
}

@Injectable()
export class AdminModerationEffectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly emails: ModerationEmails,
    private readonly tokens: AppealTokens,
    private readonly events: NotificationEvents,
  ) {}

  /** The account can take this decision now (suspend and block depend on its status). */
  async checkAccount(subjectId: string, kind: DecisionKind): Promise<void> {
    const allowed = DECISION_ALLOWED_FROM[kind];
    if (!allowed) return;
    const user = await this.prisma.user.findUnique({
      where: { id: subjectId },
      select: { status: true },
    });
    if (!user || !allowed.includes(user.status)) {
      throw invalidState(
        kind === 'suspend'
          ? 'Only an active account can be suspended.'
          : 'This account is already blocked or closed.',
      );
    }
  }

  async apply(
    admin: AuthenticatedAdministrator,
    record: ModerationCase,
    input: DecisionInput,
    context: RequestContext,
  ): Promise<void> {
    const now = new Date();
    const token = input.kind === 'suspend' || input.kind === 'block' ? this.tokens.issue() : null;
    const endsAt = input.kind === 'restrict' && input.days ? restrictionEnd(now, input.days) : null;
    const closes = input.kind === 'dismiss';
    let decisionId = '';
    let sessions: SessionsRemoved = { cancelledIds: [], leftIds: [] };
    try {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.moderationCase.updateMany({
          where: { id: record.id, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ESCALATED'] } },
          data: {
            status: closes ? 'CLOSED' : 'DECIDED',
            assigneeId: record.assigneeId ?? admin.id,
            ...(closes ? { closedAt: now, closedById: admin.id } : {}),
          },
        });
        if (count === 0) throw alreadyDecided();
        const decision = await tx.moderationDecision.create({
          select: { id: true },
          data: {
            caseId: record.id,
            userId: record.subjectId,
            kind: DB_KIND(input.kind),
            reasonCategory: REASON_TO_DB[input.reasonCategory],
            note: input.note,
            days: input.kind === 'restrict' ? input.days : null,
            endsAt,
            decidedById: admin.id,
            createdAt: now,
            appealBy: appealBy(now),
            appealTokenDigest: token?.digest ?? null,
          },
        });
        decisionId = decision.id;
        await tx.moderationCaseEvent.createMany({
          data: [
            {
              caseId: record.id,
              kind: 'DECIDED',
              administratorId: admin.id,
              note: input.note,
              createdAt: now,
            },
            ...(closes
              ? [
                  {
                    caseId: record.id,
                    kind: 'CLOSED' as const,
                    administratorId: admin.id,
                    createdAt: now,
                  },
                ]
              : []),
          ],
        });
        await tx.userReport.updateMany({
          where: { caseId: record.id },
          data: { status: closes ? 'DISMISSED' : 'REVIEWED' },
        });
        sessions = await this.applyToAccount(tx, admin, record, input, now);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyDecided();
      }
      throw error;
    }

    await this.audit.record({
      action: AUDIT.decided,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        caseId: record.id,
        case: caseNumber(record.number),
        userId: record.subjectId,
        kind: input.kind,
        reasonCategory: input.reasonCategory,
        days: input.days,
        note: input.note,
      },
    });
    const person = await this.person(record.subjectId);
    if (person && input.kind !== 'dismiss') {
      this.emails.decision(person, {
        kind: input.kind,
        reason: input.reasonCategory,
        appealBy: appealBy(now),
        endsAt,
        appealToken: token?.token ?? null,
      });
    }
    if (closes) await this.tellReporters(record.id, false);
    await this.events.decisionMade(record.subjectId, decisionId, input.kind);
    for (const sessionId of sessions.cancelledIds) {
      await this.events.sessionChanged(sessionId, {
        key: 'session.cancelled',
        actorId: null,
        recipients: await this.stillIn(sessionId, record.subjectId),
        reminders: 'cancel',
      });
    }
    for (const sessionId of sessions.leftIds) {
      await this.events.sessionChanged(sessionId, {
        key: null,
        actorId: null,
        recipients: [],
        cancelRemindersFor: [record.subjectId],
      });
    }
  }

  /** Emails everyone who reported the case that it was reviewed. */
  async tellReporters(caseId: string, actionTaken: boolean): Promise<void> {
    const reports = await this.prisma.userReport.findMany({
      where: { caseId, reporterId: { not: null } },
      select: { reporter: { select: { email: true, firstName: true, status: true } } },
    });
    const seen = new Set<string>();
    for (const { reporter } of reports) {
      if (!reporter || seen.has(reporter.email) || reporter.status !== UserStatus.ACTIVE) continue;
      seen.add(reporter.email);
      this.emails.reportReviewed(reporter, actionTaken);
    }
    await this.events.reportsReviewed(caseId);
  }

  /** An appeal changed the decision: lift what it did. */
  async reverse(
    tx: Prisma.TransactionClient,
    decision: {
      id: string;
      userId: string;
      kind: string;
      createdAt: Date;
    },
    admin: AuthenticatedAdministrator,
    now: Date,
  ): Promise<void> {
    await tx.moderationDecision.update({
      where: { id: decision.id },
      data: { reversedAt: now, reversedById: admin.id },
    });
    const kind = fromDbEnum<DecisionKind>(decision.kind);
    if (kind !== 'suspend' && kind !== 'block') return;
    // Only if the account's status still comes from this decision.
    await tx.user.updateMany({
      where: {
        id: decision.userId,
        status: kind === 'suspend' ? UserStatus.SUSPENDED : UserStatus.BLOCKED,
        restrictedAt: decision.createdAt,
      },
      data: {
        status: UserStatus.ACTIVE,
        restrictedAt: null,
        restrictionReason: null,
        restrictionDetails: null,
      },
    });
  }

  private async applyToAccount(
    tx: Prisma.TransactionClient,
    admin: AuthenticatedAdministrator,
    record: ModerationCase,
    input: DecisionInput,
    now: Date,
  ): Promise<SessionsRemoved> {
    if (input.kind !== 'suspend' && input.kind !== 'block')
      return { cancelledIds: [], leftIds: [] };
    const allowed = DECISION_ALLOWED_FROM[input.kind] ?? [];
    const { count } = await tx.user.updateMany({
      where: { id: record.subjectId, status: { in: [...allowed] } },
      data: {
        status: input.kind === 'suspend' ? UserStatus.SUSPENDED : UserStatus.BLOCKED,
        restrictedAt: now,
        restrictionReason: USER_RESTRICTION_REASON[input.reasonCategory],
        restrictionDetails:
          `Moderation decision on ${caseNumber(record.number)}: ${input.note}`.slice(0, 1000),
      },
    });
    if (count === 0) {
      throw invalidState(
        input.kind === 'suspend'
          ? 'Only an active account can be suspended.'
          : 'This account is already blocked or closed.',
      );
    }
    await tx.userSession.updateMany({
      where: { userId: record.subjectId, revokedAt: null },
      data: {
        revokedAt: now,
        revokedReason: input.kind === 'suspend' ? 'account-suspended' : 'account-blocked',
      },
    });
    await forgetPushOfEndedSessions(tx, record.subjectId, { includeUnlinked: true });
    // Their upcoming sessions end too; partners see them cancelled by StudiPod.
    const removed = await removeFromOpenSessionsIn(
      tx,
      record.subjectId,
      admin.id,
      `Moderation decision on ${caseNumber(record.number)}`,
      now,
    );
    if (input.kind === 'block') {
      await tx.userDeactivationRequest.deleteMany({
        where: { userId: record.subjectId, status: 'PENDING' },
      });
    }
    return { cancelledIds: removed.cancelledIds, leftIds: removed.leftIds };
  }

  /** The people still in a session, other than this person. */
  private async stillIn(sessionId: string, exceptId: string): Promise<string[]> {
    const seats = await this.prisma.studySessionParticipant.findMany({
      where: { sessionId, leftAt: null, response: { not: 'DECLINED' }, userId: { not: exceptId } },
      select: { userId: true },
    });
    return seats.map((seat) => seat.userId);
  }

  private person(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, firstName: true },
    });
  }
}
