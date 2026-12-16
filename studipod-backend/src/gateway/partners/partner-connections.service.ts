import { Injectable } from '@nestjs/common';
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
import { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import type { ReportReason as ModerationReason } from '../../modules/moderation/moderation.constants';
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
  type ViewContext,
} from './partner-views';

export interface BlockedView {
  readonly userId: string;
  readonly name: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly blockedAt: string;
  readonly source: BlockSource;
}

const SOURCE_TO_DB = {
  partners: 'PARTNERS',
  discover: 'DISCOVER',
  profile: 'PROFILE',
  messages: 'MESSAGES',
  requests: 'REQUESTS',
} as const satisfies Record<BlockSource, string>;

/**
 * A partner in My partners. `examId` is the exam they connected on; `viewerExamIds` (the
 * viewer's exams) marks which of the partner's exams both prepare for.
 */
export function partnerView(
  member: PoolMember,
  since: Date,
  examId: string | null,
  viewerExamIds: readonly string[],
  ctx: ViewContext,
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
  ) {}

  async partners(userId: string): Promise<{ items: PartnerView[] }> {
    const [ctx, { answers }] = await Promise.all([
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
    const members = new Map((await this.pool.members(others)).map((m) => [m.user.id, m]));
    const items = rows.flatMap((row, index) => {
      const member = members.get(others[index] ?? '');
      return member
        ? [partnerView(member, row.createdAt, row.request?.examId ?? null, viewerExamIds, ctx)]
        : [];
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

  async block(userId: string, body: BlockDto): Promise<void> {
    await this.existingOther(userId, body.userId);
    await this.prisma.$transaction((tx) => blockIn(tx, userId, body.userId, body.source));
    await this.events.blockChanged(userId, body.userId);
  }

  async unblock(userId: string, otherId: string): Promise<void> {
    await this.prisma.userBlock.deleteMany({ where: { blockerId: userId, blockedId: otherId } });
    await this.events.blockChanged(userId, otherId);
  }

  /**
   * Confidential: the report opens or joins a Moderation case about the person; they never
   * learn who sent it.
   */
  async report(userId: string, body: ReportDto): Promise<void> {
    await this.existingOther(userId, body.userId);
    await this.prisma.$transaction(async (tx) => {
      await this.cases.fileCandidateReport(tx, {
        reporterId: userId,
        reportedId: body.userId,
        reason: MODERATION_REASON[body.reason],
        details: body.details ? body.details : null,
        source: 'partners',
        messageIds: [],
      });
      if (body.alsoBlock) await blockIn(tx, userId, body.userId, 'partners');
    });
    await this.events.moderationChanged();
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

/** Blocks, ends any partnership and withdraws pending requests both ways. */
export async function blockIn(
  tx: Prisma.TransactionClient,
  userId: string,
  otherId: string,
  source: BlockSource,
): Promise<void> {
  const now = new Date();
  await tx.userBlock.upsert({
    where: { blockerId_blockedId: { blockerId: userId, blockedId: otherId } },
    create: { blockerId: userId, blockedId: otherId, source: SOURCE_TO_DB[source] },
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
}

function sourceFromDb(source: string): BlockSource {
  const entry = Object.entries(SOURCE_TO_DB).find(([, value]) => value === source);
  return (entry?.[0] as BlockSource | undefined) ?? 'partners';
}
