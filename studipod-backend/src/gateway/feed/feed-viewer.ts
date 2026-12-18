import type { PrismaService } from '../../database/prisma.service';
import { examIdsOf } from '../../modules/matching/match-score';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import type { FeedViewer } from './feed-context.service';

/**
 * Who is looking at the feed: their exams, study partners, waiting requests, blocks, mutes
 * and unfollows. Shared by the Feed and by Messages (posts sent to a chat follow the same rules).
 */
export async function loadFeedViewer(prisma: PrismaService, userId: string): Promise<FeedViewer> {
  const [user, partnerships, requests, blocks, mutes, unfollows] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true, onboarding: { select: { answers: true } } },
    }),
    prisma.partnership.findMany({
      where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true },
    }),
    prisma.connectionRequest.findMany({
      where: { senderId: userId, status: 'PENDING', expiresAt: { gt: new Date() } },
      select: { recipientId: true },
    }),
    prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.feedMute.findMany({ where: { userId }, select: { mutedId: true } }),
    prisma.feedUnfollow.findMany({ where: { userId }, select: { partnerId: true } }),
  ]);
  const answers = (user.onboarding?.answers ?? {}) as CandidateAnswers;
  return {
    id: userId,
    isEmailVerified: user.emailVerifiedAt !== null,
    examIds: examIdsOf(answers),
    partnerIds: new Set(
      partnerships.map((row) => (row.userAId === userId ? row.userBId : row.userAId)),
    ),
    requestedIds: new Set(requests.map((row) => row.recipientId)),
    blockedIds: [
      ...new Set(blocks.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId))),
    ],
    mutedIds: mutes.map((row) => row.mutedId),
    unfollowedIds: unfollows.map((row) => row.partnerId),
  };
}
