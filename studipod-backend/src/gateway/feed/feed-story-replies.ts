import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { posterContentType } from '../../modules/file-storage/feed-media';
import type { FeedViewer } from './feed-context.service';
import { activeStories, canSeeStoriesOf } from './feed-stories.rules';
import { loadFeedViewer } from './feed-viewer';

// Replies to a study partner's story: which stories can be answered, and the small preview a
// reply shows in the chat. Checked every time the chat is read, so a story that ran out, was
// deleted or removed, or that the reader may no longer see is never shown.

/** The story a chat message replies to, as the person reading the chat may see it. */
export interface StoryReplyView {
  readonly id: string;
  /**
   * False once it ran out (24 hours), was deleted or removed, or the person reading may no
   * longer see it (no longer partners, or blocked). The other fields are then null.
   */
  readonly isAvailable: boolean;
  readonly kind: 'photo' | 'video' | null;
  /** The photo or the video's cover still; signed and short-lived. */
  readonly imageUrl: string | null;
  /** Whose story it is, to open it in the story viewer. */
  readonly ownerId: string | null;
  /** When it runs out. */
  readonly expiresAt: string | null;
}

export const unavailableStory = (id: string): StoryReplyView => ({
  id,
  isAvailable: false,
  kind: null,
  imageUrl: null,
  ownerId: null,
  expiresAt: null,
});

const STORY_CARD_SELECT = {
  id: true,
  ownerId: true,
  kind: true,
  fileKey: true,
  contentType: true,
  posterKey: true,
  expiresAt: true,
} as const;

/** Live stories, not run out, whose owner the viewer may see stories of. */
async function visibleStories(
  prisma: PrismaService,
  viewer: FeedViewer,
  storyIds: readonly string[],
  now: Date,
) {
  const rows = await prisma.feedStory.findMany({
    where: { AND: [{ id: { in: [...storyIds] } }, activeStories(now)] },
    select: STORY_CARD_SELECT,
  });
  return rows.filter((row) => canSeeStoriesOf(viewer, row.ownerId));
}

/**
 * The story, when this person may reply to it now: live, not run out, and a study partner's
 * that neither of them blocked. Their own story comes back too (the caller refuses it).
 */
export async function repliableStory(
  prisma: PrismaService,
  userId: string,
  storyId: string,
): Promise<{ id: string; ownerId: string } | null> {
  const viewer = await loadFeedViewer(prisma, userId);
  const [story] = await visibleStories(prisma, viewer, [storyId], new Date());
  return story ? { id: story.id, ownerId: story.ownerId } : null;
}

/** Previews of these stories as `userId` sees them; ones they may not see are unavailable. */
export async function storyReplyCards(
  prisma: PrismaService,
  storage: ObjectStorage,
  userId: string,
  storyIds: readonly string[],
): Promise<Map<string, StoryReplyView>> {
  const ids = [...new Set(storyIds)];
  const cards = new Map(ids.map((id) => [id, unavailableStory(id)]));
  if (ids.length === 0) return cards;
  const now = new Date();
  const viewer = await loadFeedViewer(prisma, userId);
  const rows = await visibleStories(prisma, viewer, ids, now);
  const canSign = storage.isPrivateConfigured();
  for (const row of rows) {
    const isVideo = row.kind === 'VIDEO';
    const stillKey = isVideo ? row.posterKey : row.fileKey;
    const stillType = isVideo ? posterContentType(stillKey ?? '') : row.contentType;
    cards.set(row.id, {
      id: row.id,
      isAvailable: true,
      kind: isVideo ? 'video' : 'photo',
      imageUrl:
        stillKey && canSign ? await storage.signedPrivateViewUrl(stillKey, stillType, now) : null,
      ownerId: row.ownerId,
      expiresAt: row.expiresAt.toISOString(),
    });
  }
  return cards;
}
