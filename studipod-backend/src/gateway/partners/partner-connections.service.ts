import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  fullName,
  MatchingPoolService,
  orderedPair,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import { examIdsOf } from '../../modules/matching/match-score';
import type { BlockActor, BlockAlert } from '../../modules/moderation/moderation-block-alerts';
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import {
  BLOCK_SOURCE_TO_DB as SOURCE_TO_DB,
  type BlockContext,
  type ReportReason as ModerationReason,
} from '../../modules/moderation/moderation.constants';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { BlockDto, ReportDto } from './dto/partners.dto';
import type { BlockSource, ReportReason } from './partners.constants';
import { invalidField, partnerNotFound } from './partners.errors';
import { PartnersContextService } from './partners-context.service';
import {
  cityOf,
  examsOf,
  initialsOf,
  professionOf,
  type PartnerView,
  type PresenceView,
  type ViewContext,
} from './partner-views';

const HIDDEN: PresenceView = { isOnline: false, lastSeenAt: null, presenceVisible: false };

export interface BlockedView {
  readonly userId: string;
  readonly name: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly blockedAt: string;
  readonly source: BlockSource;
}

/**
 * A partner in My partners. `examId` is the exam they connected on; `viewerExamIds` (the
 * viewer's exams) marks which of the partner's exams both prepare for; `presence` is their
 * status as the viewer may see it (hidden when left out).
 */
export function partnerView(
  member: PoolMember,
  since: Date,
  examId: string | null,
  viewerExamIds: readonly string[],
  ctx: ViewContext,
  presence: PresenceView = HIDDEN,
): PartnerView {
  const { user, answers } = member;
  const exam = examId ?? answers.exam?.exams[0]?.examId ?? null;
  return {
    id: user.id,
    name: fullName(user),
    firstName: user.firstName.trim(),
    initials: initialsOf(user),
    photoUrl: ctx.photoUrl(user.photoKey),
    profession: professionOf(answers, ctx.catalogue),
    city: cityOf(answers, ctx.catalogue),
    examName: exam ? (ctx.catalogue.exam(exam)?.name ?? null) : null,
    exams: examsOf(answers, viewerExamIds, ctx.catalogue, { all: true }),
    since: since.toISOString(),
    sessions: 0,
    ...presence,
  };
}

/** Find partners › My partners, and blocking and reporting from anywhere in the webapp. */
@Injectable()
export class PartnerConnectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly context: PartnersContextService,
    private readonly storage: ObjectStorage,
    private readonly cases: ModerationCasesService,
    private readonly events: NotificationEvents,
    private readonly alerts: AdminAlerts,
  ) {}

  async partners(userId: string): Promise<{ items: PartnerView[] }> {
    const [ctx, { user, answers }] = await Promise.all([
      this.context.view(),
      this.context.viewer(userId),
    ]);
    const viewerExamIds = examIdsOf(answers);
    const rows = await this.prisma.partnership.findMany({
      where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
      include: { request: { select: { examId: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const others = rows.map((row) => (row.userAId === userId ? row.userBId : row.userAId));
    const found = await this.pool.members(others);
    const members = new Map(found.map((m) => [m.user.id, m]));
    const presences = await this.context.presences(
      user.showOnlineStatus,
      found.map((m) => m.user),
      ctx,
    );
    const items = rows.flatMap((row, index) => {
      const member = members.get(others[index] ?? '');
      if (!member) return [];
      const examId = row.request?.examId ?? null;
      const presence = presences.get(member.user.id);
      return [partnerView(member, row.createdAt, examId, viewerExamIds, ctx, presence)];
    });
    return { items };
  }

  /** Ends the partnership. The other person isn’t told. */
  async remove(userId: string, otherId: string): Promise<void> {
    const [userAId, userBId] = orderedPair(userId, otherId);
    const ended = await this.prisma.partnership.updateMany({
      where: { userAId, userBId, endedAt: null },
      data: { endedAt: new Date(), endedById: userId },
    });
    if (ended.count === 0) throw partnerNotFound();
  }

  async blocks(userId: string): Promise<{ items: BlockedView[] }> {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerId: userId },
      include: { blocked: { select: { firstName: true, lastName: true, photoKey: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: rows.map((row) => ({
        userId: row.blockedId,
        name: fullName(row.blocked),
        initials: initialsOf(row.blocked),
        photoUrl: this.storage.publicUrlOrNull(row.blocked.photoKey),
        blockedAt: row.createdAt.toISOString(),
        source: sourceFromDb(row.source),
      })),
    };
  }

  /**
   * Blocks the person. The StudiPod team is let know (a block signal in Moderation); the
   * person isn't told, and never learns who blocked them.
   */
  async block(userId: string, body: BlockDto): Promise<void> {
    await this.existingOther(userId, body.userId);
    const alert = await this.prisma.$transaction(async (tx) =>
      blockIn(
        tx,
        this.cases,
        userId,
        body.userId,
        body.source,
        await conversationContext(tx, userId, body.userId, body.source),
      ),
    );
    await this.events.blockChanged(userId, body.userId);
    if (alert) await this.events.moderationChanged();
    if (alert) await this.alerts.moderationReported(alert.caseId, 'block');
  }

  /** Unblocks. What Moderation was told stays, marked as unblocked. */
  async unblock(userId: string, otherId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.userBlock.deleteMany({ where: { blockerId: userId, blockedId: otherId } });
      await this.cases.markUnblocked(tx, userId, otherId);
    });
    await this.events.blockChanged(userId, otherId);
  }

  /**
   * Confidential: the report opens or joins a Moderation case about the person; they never
   * learn who sent it.
   */
  async report(userId: string, body: ReportDto): Promise<void> {
    await this.existingOther(userId, body.userId);
    const caseId = await this.prisma.$transaction(async (tx) => {
      const filed = await this.cases.fileCandidateReport(tx, {
        reporterId: userId,
        reportedId: body.userId,
        reason: MODERATION_REASON[body.reason],
        details: body.details ? body.details : null,
        source: 'partners',
        messageIds: [],
      });
      if (body.alsoBlock) {
        await blockIn(tx, this.cases, userId, body.userId, 'partners', { reportCaseId: filed });
      }
      return filed;
    });
    await this.events.moderationChanged();
    await this.alerts.moderationReported(caseId);
    if (body.alsoBlock) await this.events.blockChanged(userId, body.userId);
  }

  private async existingOther(userId: string, otherId: string): Promise<void> {
    if (otherId === userId) throw invalidField('userId', 'self', 'You can’t do this to yourself.');
    const exists = await this.prisma.user.count({ where: { id: otherId } });
    if (exists === 0) throw partnerNotFound();
  }
}

const MODERATION_REASON: Record<ReportReason, ModerationReason> = {
  offensive: 'offensive',
  harassment: 'harassment',
  'no-show': 'noShow',
  fake: 'fake',
  spam: 'spam',
  other: 'other',
};

/** Where a block happened, for Moderation, and the case of a report sent with it. */
export interface BlockOptions {
  readonly context?: BlockContext | null;
  readonly conversationId?: string | null;
  readonly groupId?: string | null;
  /** Report + Also block: the report's case, so the team isn't alerted twice. */
  readonly reportCaseId?: string | null;
  /** Only a candidate's own block alerts Moderation. */
  readonly by?: BlockActor;
}

/**
 * Blocks, ends any partnership and withdraws pending requests both ways. A new block by a
 * candidate alerts Moderation (returned); blocking someone already blocked changes nothing.
 */
export async function blockIn(
  tx: Prisma.TransactionClient,
  cases: Pick<ModerationCasesService, 'fileBlock'>,
  userId: string,
  otherId: string,
  source: BlockSource,
  options: BlockOptions = {},
): Promise<BlockAlert | null> {
  const now = new Date();
  const pair = { blockerId: userId, blockedId: otherId };
  const already = await tx.userBlock.findUnique({
    where: { blockerId_blockedId: pair },
    select: { blockerId: true },
  });
  await tx.userBlock.upsert({
    where: { blockerId_blockedId: pair },
    create: { ...pair, source: SOURCE_TO_DB[source] },
    update: {},
  });
  const [userAId, userBId] = orderedPair(userId, otherId);
  await tx.partnership.updateMany({
    where: { userAId, userBId, endedAt: null },
    data: { endedAt: now, endedById: userId },
  });
  await tx.connectionRequest.updateMany({
    where: {
      status: 'PENDING',
      OR: [
        { senderId: userId, recipientId: otherId },
        { senderId: otherId, recipientId: userId },
      ],
    },
    data: { status: 'WITHDRAWN', respondedAt: now },
  });
  if (already) return null;
  return cases.fileBlock(tx, { blockerId: userId, blockedId: otherId, source, ...options }, now);
}

/**
 * A block from Messages happened in their one-to-one conversation (or the message request
 * in it). Nothing for other sources.
 */
async function conversationContext(
  tx: Prisma.TransactionClient,
  userId: string,
  otherId: string,
  source: BlockSource,
): Promise<Pick<BlockOptions, 'context' | 'conversationId'>> {
  if (source !== 'messages') return {};
  const [userAId, userBId] = orderedPair(userId, otherId);
  const conversation = await tx.conversation.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
    select: { id: true, requesterId: true, acceptedAt: true },
  });
  if (!conversation) return {};
  const isRequest = conversation.requesterId !== null && conversation.acceptedAt === null;
  return {
    context: isRequest ? 'messageRequest' : 'conversation',
    conversationId: conversation.id,
  };
}

function sourceFromDb(source: string): BlockSource {
  const entry = Object.entries(SOURCE_TO_DB).find(([, value]) => value === source);
  return (entry?.[0] as BlockSource | undefined) ?? 'partners';
}
