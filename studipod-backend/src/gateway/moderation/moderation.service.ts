import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { emailConfig } from '../../config/email.config';
import { PrismaService } from '../../database/prisma.service';
import { AppealTokens } from '../../modules/moderation/appeal-tokens';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import {
  MODERATION_RULES as RULES,
  fromDbEnum,
  type AppealStatus,
  type DecisionKind,
  type NoticeKind,
  type ReportReason,
} from '../../modules/moderation/moderation.constants';
import { canAppeal } from '../../modules/moderation/moderation-rules';
import { alreadyAppealed, appealClosed, invalidToken, noticeNotFound } from './moderation.errors';

export interface NoticeView {
  readonly id: string;
  readonly kind: NoticeKind;
  readonly reasonCategory: ReportReason;
  readonly createdAt: string;
  readonly endsAt: string | null;
  readonly appealBy: string;
  readonly canAppeal: boolean;
  readonly appeal: {
    readonly status: AppealStatus;
    readonly createdAt: string;
    readonly answeredAt: string | null;
  } | null;
  readonly isChanged: boolean;
  readonly seenAt: string | null;
}

export interface StandingView {
  readonly restriction: { readonly until: string; readonly reasonCategory: ReportReason } | null;
  readonly notices: NoticeView[];
  readonly reportUpdates: {
    readonly id: string;
    readonly at: string;
    readonly outcome: 'actionTaken' | 'noAction';
  }[];
}

interface TokenDecision {
  readonly kind: NoticeKind;
  readonly reasonCategory: ReportReason;
  readonly createdAt: string;
}

const NOTICE_INCLUDE = {
  appeal: { select: { status: true, createdAt: true, answeredAt: true } },
} as const;

type DecisionRow = Awaited<ReturnType<PrismaService['moderationDecision']['findFirstOrThrow']>> & {
  appeal: { status: string; createdAt: Date; answeredAt: Date | null } | null;
};

/**
 * The candidate's side of Moderation: notices about decisions, the messaging restriction,
 * appeals (signed in, or by the one-time link for suspended or blocked people) and updates
 * on reports they sent. Never shows the administrator's note or name.
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cases: ModerationCasesService,
    private readonly tokens: AppealTokens,
    @Inject(emailConfig.KEY) private readonly email: ConfigType<typeof emailConfig>,
  ) {}

  async standing(userId: string): Promise<StandingView> {
    const now = new Date();
    const noticesSince = new Date(now.getTime() - RULES.noticeDays * RULES.dayMs);
    const updatesSince = new Date(now.getTime() - RULES.reportUpdateDays * RULES.dayMs);
    const [restriction, decisions, closed] = await Promise.all([
      this.cases.activeRestriction(userId, now),
      this.prisma.moderationDecision.findMany({
        where: { userId, kind: { not: 'DISMISS' }, createdAt: { gte: noticesSince } },
        include: NOTICE_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.moderationCase.findMany({
        where: {
          status: 'CLOSED',
          closedAt: { gte: updatesSince },
          reports: { some: { reporterId: userId } },
        },
        select: { id: true, closedAt: true, decision: { select: { kind: true } } },
        orderBy: { closedAt: 'desc' },
      }),
    ]);
    return {
      restriction: restriction
        ? { until: restriction.until.toISOString(), reasonCategory: restriction.reasonCategory }
        : null,
      notices: decisions.map((decision) => noticeView(decision, now)),
      reportUpdates: closed.map((row) => ({
        id: row.id,
        at: (row.closedAt ?? now).toISOString(),
        outcome: row.decision && row.decision.kind !== 'DISMISS' ? 'actionTaken' : 'noAction',
      })),
    };
  }

  async seen(userId: string, decisionId: string): Promise<void> {
    const decision = await this.prisma.moderationDecision.findFirst({
      where: { id: decisionId, userId, kind: { not: 'DISMISS' } },
      select: { id: true },
    });
    if (!decision) throw noticeNotFound();
    await this.prisma.moderationDecision.updateMany({
      where: { id: decision.id, seenAt: null },
      data: { seenAt: new Date() },
    });
  }

  async appeal(userId: string, decisionId: string, message: string): Promise<NoticeView> {
    const decision = await this.prisma.moderationDecision.findFirst({
      where: { id: decisionId, userId, kind: { not: 'DISMISS' } },
      include: NOTICE_INCLUDE,
    });
    if (!decision) throw noticeNotFound();
    const now = new Date();
    await this.createAppeal(decision, message, now);
    const updated = await this.prisma.moderationDecision.findUniqueOrThrow({
      where: { id: decision.id },
      include: NOTICE_INCLUDE,
    });
    return noticeView(updated, now);
  }

  /** Public: what the one-time link is about. */
  async tokenDecision(
    token: string,
  ): Promise<TokenDecision & { appealBy: string; alreadyAppealed: boolean; supportEmail: string }> {
    const decision = await this.byToken(token, new Date());
    return {
      ...tokenDecisionView(decision),
      appealBy: decision.appealBy.toISOString(),
      alreadyAppealed: decision.appeal !== null,
      // People who can't log in reach support by email, not through Help.
      supportEmail: this.email.brand.supportEmail,
    };
  }

  /** Public: appeal with the one-time link. The link stops working once used. */
  async appealByToken(token: string, message: string): Promise<{ decision: TokenDecision }> {
    const now = new Date();
    const decision = await this.byToken(token, now);
    await this.createAppeal(decision, message, now, true);
    return { decision: tokenDecisionView(decision) };
  }

  private async byToken(token: string, now: Date): Promise<DecisionRow> {
    const decision = await this.prisma.moderationDecision.findUnique({
      where: { appealTokenDigest: this.tokens.digest(token) },
      include: NOTICE_INCLUDE,
    });
    const expires = decision
      ? decision.createdAt.getTime() + RULES.appealTokenDays * RULES.dayMs
      : 0;
    if (!decision || decision.reversedAt || now.getTime() > expires) {
      throw invalidToken(this.email.brand.supportEmail);
    }
    return decision;
  }

  private async createAppeal(
    decision: DecisionRow,
    message: string,
    now: Date,
    withToken = false,
  ): Promise<void> {
    if (decision.appeal) throw alreadyAppealed();
    const open = canAppeal(
      {
        kind: fromDbEnum<DecisionKind>(decision.kind),
        appealBy: decision.appealBy,
        reversedAt: decision.reversedAt,
        hasAppeal: false,
      },
      now,
    );
    if (!open) throw appealClosed(withToken ? this.email.brand.supportEmail : undefined);
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.moderationAppeal.findUnique({
        where: { decisionId: decision.id },
        select: { id: true },
      });
      if (existing) throw alreadyAppealed();
      await tx.moderationAppeal.create({
        data: { decisionId: decision.id, userId: decision.userId, message: message.trim() },
      });
      await tx.moderationCaseEvent.create({
        data: { caseId: decision.caseId, kind: 'APPEALED', byCandidate: true, createdAt: now },
      });
      if (withToken) {
        await tx.moderationDecision.update({
          where: { id: decision.id },
          data: { appealTokenUsedAt: now },
        });
      }
    });
  }
}

function noticeView(decision: DecisionRow, now: Date): NoticeView {
  return {
    id: decision.id,
    kind: fromDbEnum<NoticeKind>(decision.kind),
    reasonCategory: fromDbEnum<ReportReason>(decision.reasonCategory),
    createdAt: decision.createdAt.toISOString(),
    endsAt: decision.endsAt?.toISOString() ?? null,
    appealBy: decision.appealBy.toISOString(),
    canAppeal: canAppeal(
      {
        kind: fromDbEnum<DecisionKind>(decision.kind),
        appealBy: decision.appealBy,
        reversedAt: decision.reversedAt,
        hasAppeal: decision.appeal !== null,
      },
      now,
    ),
    appeal: decision.appeal
      ? {
          status: fromDbEnum<AppealStatus>(decision.appeal.status),
          createdAt: decision.appeal.createdAt.toISOString(),
          answeredAt: decision.appeal.answeredAt?.toISOString() ?? null,
        }
      : null,
    isChanged: decision.reversedAt !== null,
    seenAt: decision.seenAt?.toISOString() ?? null,
  };
}

function tokenDecisionView(decision: DecisionRow): TokenDecision {
  return {
    kind: fromDbEnum<NoticeKind>(decision.kind),
    reasonCategory: fromDbEnum<ReportReason>(decision.reasonCategory),
    createdAt: decision.createdAt.toISOString(),
  };
}
