import type { PrismaService } from '../../../database/prisma.service';

const OPEN_REPORT = { resolvedAt: null } as const;

/**
 * Feed in the sidebar: live posts, reels, comments, photos, profile collections and stories
 * with reports waiting. Shared by the summary endpoint and the `feed:summary` socket event.
 */
export async function countFeedWaiting(prisma: PrismaService): Promise<number> {
  const [content, comments, photos, collections, stories] = await Promise.all([
    prisma.feedPost.count({ where: { status: 'LIVE', reports: { some: OPEN_REPORT } } }),
    prisma.feedComment.count({ where: { status: 'LIVE', reports: { some: OPEN_REPORT } } }),
    prisma.feedPhoto.count({
      where: { kind: 'PHOTO', status: 'LIVE', reports: { some: OPEN_REPORT } },
    }),
    prisma.feedCollection.count({ where: { status: 'LIVE', reports: { some: OPEN_REPORT } } }),
    prisma.feedStory.count({ where: { status: 'LIVE', reports: { some: OPEN_REPORT } } }),
  ]);
  return content + comments + photos + collections + stories;
}
