import { isFresh } from '../../lib/expiry';
import type { FeedPost } from '../../lib/types';

/** Things the Feed home skips or folds, from what you did during this visit. */
export type FeedFilters = {
  deleted: Readonly<Record<string, true>>;
  notInterested: Readonly<Record<string, true>>;
  muted: Readonly<Record<string, true>>;
  blocked: Readonly<Record<string, true>>;
};

/**
 * The Feed in order: posts you just shared, then everyone else's. Deleted posts, posts you
 * marked "Not interested" and posts by people you muted or blocked are left out. Hidden posts
 * stay (they fold into a "Post hidden" row with Undo).
 */
export function visibleFeedPosts(
  shared: readonly FeedPost[],
  posts: readonly FeedPost[],
  filters: FeedFilters,
): readonly FeedPost[] {
  const seen = new Set<string>();
  return [...shared, ...posts].filter((post) => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    if (filters.deleted[post.id] || filters.notInterested[post.id]) return false;
    // Posts and reels leave the Feed 24 hours after they were posted.
    if (!isFresh(post)) return false;
    return !filters.muted[post.authorId] && !filters.blocked[post.authorId];
  });
}
