import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { posterContentType } from '../../modules/file-storage/feed-media';
import { fullName } from '../../modules/matching/matching-pool.service';
import { initialsOf } from '../partners/partner-views';
import type { FeedViewer } from './feed-context.service';
import { loadFeedViewer } from './feed-viewer';
import { visibleTo } from './feed-where';

/** Longest caption shown on a shared post's card; the rest is cut with "…". */
export const SHARED_POST_TEXT_MAX = 200;

/** A Feed post or reel sent to a chat, as the person reading the chat may see it. */
export interface SharedPostView {
  readonly id: string;
  /**
   * False when it was deleted, StudiPod removed or hid it, or it isn't shared with the
   * person reading (another exam, partners only, or someone blocked). Nothing else is said.
   */
  readonly isAvailable: boolean;
  readonly kind: 'post' | 'reel' | null;
  readonly author: {
    readonly id: string;
    readonly fullName: string;
    readonly initials: string;
    readonly avatarUrl: string | null;
  } | null;
  /** The caption, cut to 200 characters. */
  readonly text: string | null;
  /** The first photo, a video's cover still or the reel's cover; signed and short-lived. */
  readonly imageUrl: string | null;
  /** The card shows a play sign. */
  readonly isVideo: boolean;
  /** How many photos and videos a post has (0 for reels). */
  readonly mediaCount: number;
}

export const unavailablePost = (id: string): SharedPostView => ({
  id,
  isAvailable: false,
  kind: null,
  author: null,
  text: null,
  imageUrl: null,
  isVideo: false,
  mediaCount: 0,
});

const SHARED_POST_SELECT = {
  id: true,
  kind: true,
  text: true,
  posterKey: true,
  author: { select: { id: true, firstName: true, lastName: true, photoKey: true } },
  photos: {
    where: { status: { not: 'REMOVED' } },
    orderBy: { position: 'asc' },
    select: { kind: true, fileKey: true, contentType: true, posterKey: true },
  },
} as const;

/** Live posts the viewer may open: what can be sent to a chat, and what a chat card shows. */
const openableBy = (viewer: FeedViewer) => ({
  AND: [visibleTo(viewer), { status: 'LIVE' as const }],
});

/** The post, when this person may send it to a chat (live and shared with them); else null. */
export async function shareablePost(
  prisma: PrismaService,
  userId: string,
  postId: string,
): Promise<{ id: string } | null> {
  const viewer = await loadFeedViewer(prisma, userId);
  return prisma.feedPost.findFirst({
    where: { AND: [{ id: postId }, openableBy(viewer)] },
    select: { id: true },
  });
}

async function signed(
  storage: ObjectStorage,
  key: string | null,
  contentType: string,
  now: Date,
): Promise<string | null> {
  if (!key || !storage.isPrivateConfigured()) return null;
  return storage.signedPrivateViewUrl(key, contentType, now);
}

/** Cards for these posts as `userId` sees them; ids they may not open come back unavailable. */
export async function sharedPostCards(
  prisma: PrismaService,
  storage: ObjectStorage,
  userId: string,
  postIds: readonly string[],
): Promise<Map<string, SharedPostView>> {
  const ids = [...new Set(postIds)];
  const cards = new Map(ids.map((id) => [id, unavailablePost(id)]));
  if (ids.length === 0) return cards;
  const viewer = await loadFeedViewer(prisma, userId);
  const rows = await prisma.feedPost.findMany({
    where: { AND: [{ id: { in: ids } }, openableBy(viewer)] },
    select: SHARED_POST_SELECT,
  });
  const now = new Date();
  for (const row of rows) {
    const first = row.photos[0];
    const isReel = row.kind === 'REEL';
    const stillKey = isReel
      ? row.posterKey
      : first?.kind === 'VIDEO'
        ? first.posterKey
        : (first?.fileKey ?? null);
    const stillType =
      !isReel && first?.kind === 'PHOTO'
        ? (first.contentType ?? 'image/jpeg')
        : posterContentType(stillKey ?? '');
    const text = row.text.trim();
    cards.set(row.id, {
      id: row.id,
      isAvailable: true,
      kind: isReel ? 'reel' : 'post',
      author: {
        id: row.author.id,
        fullName: fullName(row.author),
        initials: initialsOf(row.author),
        avatarUrl: storage.publicUrlOrNull(row.author.photoKey),
      },
      text:
        text.length > SHARED_POST_TEXT_MAX ? `${text.slice(0, SHARED_POST_TEXT_MAX - 1)}…` : text,
      imageUrl: await signed(storage, stillKey, stillType, now),
      isVideo: isReel || first?.kind === 'VIDEO',
      mediaCount: isReel ? 0 : row.photos.length,
    });
  }
  return cards;
}
