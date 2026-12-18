import type { PrismaService } from '../../database/prisma.service';
import type { FeedItemStatus, FeedPostKind } from '../../database/prisma/generated/client';
import { FEED_ACTIVITY_KEYS } from './event-notification-catalogue';
import { messagePreview } from './notification-catalogue';
import { NOTIFICATION_RULES } from './notifications.constants';

// The words of feed activity notices (likes, comments and replies, see
// event-notification-catalogue.ts): whether it was a post or a reel, the start of its caption
// and the comment or reply. Notices carry only ids; the words are read when the notice is
// shown or sent, so a caption edited later shows its new words and a removed comment none.

export interface FeedPostFacts {
  readonly kind: FeedPostKind;
  readonly text: string;
  readonly status: FeedItemStatus;
}

export interface FeedCommentFacts {
  readonly text: string;
  readonly status: FeedItemStatus;
}

export interface FeedActivityLookups {
  readonly posts: ReadonlyMap<string, FeedPostFacts>;
  readonly comments: ReadonlyMap<string, FeedCommentFacts>;
}

const ACTIVITY_KEYS: ReadonlySet<string> = new Set(FEED_ACTIVITY_KEYS);

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

export const isFeedActivityKey = (key: string): boolean => ACTIVITY_KEYS.has(key);

/** The posts and comments the feed activity notices among `items` refer to. */
export async function loadFeedActivityLookups(
  prisma: PrismaService,
  items: readonly { readonly key: string; readonly data: Readonly<Record<string, unknown>> }[],
): Promise<FeedActivityLookups> {
  const postIds = new Set<string>();
  const commentIds = new Set<string>();
  for (const item of items) {
    if (!isFeedActivityKey(item.key)) continue;
    const postId = str(item.data.postId);
    if (postId) postIds.add(postId);
    const commentId = str(item.data.commentId);
    if (commentId) commentIds.add(commentId);
  }
  const [posts, comments] = await Promise.all([
    postIds.size === 0
      ? Promise.resolve([])
      : prisma.feedPost.findMany({
          where: { id: { in: [...postIds] } },
          select: { id: true, kind: true, text: true, status: true },
        }),
    commentIds.size === 0
      ? Promise.resolve([])
      : prisma.feedComment.findMany({
          where: { id: { in: [...commentIds] } },
          select: { id: true, text: true, status: true },
        }),
  ]);
  return {
    posts: new Map(posts.map((row) => [row.id, row])),
    comments: new Map(comments.map((row) => [row.id, row])),
  };
}

/** One line of the words, unless StudiPod removed the item (then nothing is repeated). */
function previewOf(item: { readonly text: string; readonly status: FeedItemStatus }): string {
  if (item.status === 'REMOVED') return '';
  return messagePreview(item.text, NOTIFICATION_RULES.messagePreviewMax);
}

/** `feedItem`, `postPreview` and `commentPreview` for a like, comment or reply notice. */
export function feedActivityFields(
  key: string,
  data: Readonly<Record<string, unknown>>,
  lookups: FeedActivityLookups | undefined,
): Record<string, string> {
  if (!isFeedActivityKey(key)) return {};
  const postId = str(data.postId);
  const post = postId ? lookups?.posts.get(postId) : undefined;
  const kind = post ? post.kind.toLowerCase() : str(data.feedKind);
  const fields: Record<string, string> = { feedItem: kind === 'reel' ? 'reel' : 'post' };
  if (post) fields.postPreview = previewOf(post);
  const commentId = str(data.commentId);
  const comment = commentId ? lookups?.comments.get(commentId) : undefined;
  // A deleted comment is gone from the lookups: the notice falls back to its own words.
  fields.commentPreview = comment ? previewOf(comment) : '';
  return fields;
}
