import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import {
  CASE_REASON_TO_DB,
  REASON_TO_DB,
  fromDbEnum,
  toDbEnum,
  type CaseKind,
  type CaseReason,
  type CaseStatus,
  type ReportReason,
  type Severity,
} from './moderation.constants';
import { JOINABLE_STATUSES, dueAt, severityOf, withReport } from './moderation-rules';
import {
  fileBlock,
  markUnblocked,
  type BlockAlert,
  type CandidateBlock,
} from './moderation-block-alerts';

type Tx = Prisma.TransactionClient;

export interface CandidateReport {
  readonly reporterId: string;
  readonly reportedId: string;
  readonly reason: ReportReason;
  readonly details: string | null;
  readonly source: 'partners' | 'messages' | 'groups' | 'sessions';
  /** Reported messages; a report with messages opens or joins a "messages" case. */
  readonly messageIds: readonly string[];
  /** The study group whose chat the messages came from (source "groups"). */
  readonly groupId?: string | null;
}

export interface AdminReport {
  readonly administratorId: string;
  readonly userId: string;
  readonly reason: ReportReason;
  readonly details: string;
}

const JOINABLE_DB = JOINABLE_STATUSES.map(toDbEnum) as (
  'SUBMITTED' | 'UNDER_REVIEW' | 'ESCALATED'
)[];

/**
 * Files reports into Moderation cases. A report joins the open case about the same person
 * and kind (not yet decided); otherwise it opens a new one. Reporters are never named on
 * the case: events only record that a candidate added a report.
 */
@Injectable()
export class ModerationCasesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Saves a candidate's report and files it. Run inside the caller's transaction. */
  async fileCandidateReport(tx: Tx, report: CandidateReport, now = new Date()): Promise<string> {
    const kind: CaseKind = report.messageIds.length > 0 ? 'messages' : 'user';
    const caseId = await this.caseFor(tx, report.reportedId, kind, report.reason, now, null);
    const created = await tx.userReport.create({
      data: {
        reporterId: report.reporterId,
        reportedId: report.reportedId,
        reason: REASON_TO_DB[report.reason],
        details: report.details,
        source: report.source,
        groupId: report.groupId ?? null,
        caseId,
        createdAt: now,
        messages: {
          create: [...new Set(report.messageIds)].map((messageId) => ({ messageId })),
        },
      },
    });
    return created.caseId ?? caseId;
  }

  /** Moderation › Blocks › Open a report: an administrator opens (or adds to) a user case. */
  async fileAdminReport(tx: Tx, report: AdminReport, now = new Date()): Promise<string> {
    const caseId = await this.caseFor(tx, report.userId, 'user', report.reason, now, report);
    await tx.userReport.create({
      data: {
        reporterId: null,
        openedById: report.administratorId,
        reportedId: report.userId,
        reason: REASON_TO_DB[report.reason],
        details: report.details,
        source: 'admin',
        caseId,
        createdAt: now,
      },
    });
    return caseId;
  }

  /**
   * A candidate's new block alerts Moderation (see moderation-block-alerts.ts). Run inside the
   * caller's transaction. Null for blocks by an administrator or the system.
   */
  fileBlock(tx: Tx, block: CandidateBlock, now = new Date()): Promise<BlockAlert | null> {
    return fileBlock(tx, block, now);
  }

  /** The person unblocked: the block signal stays, marked as unblocked. */
  async markUnblocked(
    tx: Tx | PrismaService,
    blockerId: string,
    blockedId: string,
    now = new Date(),
  ): Promise<void> {
    await markUnblocked(tx, blockerId, blockedId, now);
  }

  private async caseFor(
    tx: Tx,
    subjectId: string,
    kind: CaseKind,
    reason: ReportReason,
    now: Date,
    admin: AdminReport | null,
  ): Promise<string> {
    const existing = await tx.moderationCase.findFirst({
      where: {
        subjectId,
        kind: kind === 'messages' ? 'MESSAGES' : 'USER',
        status: { in: JOINABLE_DB },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) {
      const next = withReport(
        {
          reason: fromDbEnum<CaseReason>(existing.reason),
          severity: fromDbEnum<Severity>(existing.severity),
          dueAt: existing.dueAt,
        },
        reason,
        now,
      );
      await tx.moderationCase.update({
        where: { id: existing.id },
        data: {
          reason: CASE_REASON_TO_DB[next.reason],
          severity: toDbEnum(next.severity) as 'HIGH' | 'MEDIUM' | 'LOW',
          dueAt: next.dueAt,
          events: {
            create: {
              kind: 'REPORT_ADDED',
              byCandidate: admin === null,
              administratorId: admin?.administratorId ?? null,
              createdAt: now,
            },
          },
        },
      });
      return existing.id;
    }
    const severity = severityOf(reason);
    const created = await tx.moderationCase.create({
      data: {
        kind: kind === 'messages' ? 'MESSAGES' : 'USER',
        subjectId,
        reason: REASON_TO_DB[reason],
        severity: toDbEnum(severity) as 'HIGH' | 'MEDIUM' | 'LOW',
        dueAt: dueAt(severity, now),
        createdAt: now,
        events: {
          create: {
            kind: 'SUBMITTED',
            byCandidate: admin === null,
            administratorId: admin?.administratorId ?? null,
            createdAt: now,
          },
        },
      },
    });
    return created.id;
  }

  /** The person's messaging restriction, if one is running. */
  async activeRestriction(
    userId: string,
    now = new Date(),
  ): Promise<{ until: Date; reasonCategory: ReportReason } | null> {
    const decision = await this.prisma.moderationDecision.findFirst({
      where: { userId, kind: 'RESTRICT', reversedAt: null, endsAt: { gt: now } },
      orderBy: { endsAt: 'desc' },
      select: { endsAt: true, reasonCategory: true },
    });
    if (!decision?.endsAt) return null;
    return {
      until: decision.endsAt,
      reasonCategory: fromDbEnum<ReportReason>(decision.reasonCategory),
    };
  }
}

export const caseStatusOf = (value: string): CaseStatus => fromDbEnum<CaseStatus>(value);
