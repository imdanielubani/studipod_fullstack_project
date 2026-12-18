'use client';

import { useMemo } from 'react';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedOverlay } from '../../lib/feed-ui-store';
import type { FeedPost } from '../../lib/types';
import { profilePosts } from '../profile/profile-data';
import { resolvePost } from './post-lookup';

type ViewerOverlay = Extract<FeedOverlay, { kind: 'viewer' }>;

/**
 * The posts the viewer moves through, in order, and where the opened one sits. The list
 * the viewer was opened from wins (the Feed, a profile grid); opened from a profile without
 * one, it is that person's posts; otherwise just the one post. Deleted, hidden, removed and
 * blocked posts are left out, but the opened post always stays so the viewer can show it.
 */
export function useViewerSequence(overlay: ViewerOverlay, opened: FeedPost): readonly FeedPost[] {
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  const hidden = useFeedStore((state) => state.hidden);
  const blocked = useFeedStore((state) => state.blocked);

  return useMemo(() => {
    const ids =
      overlay.sequence ??
      (overlay.fromProfile
        ? profilePosts(opened.authorId, deleted).map((post) => post.id)
        : [opened.id]);
    const posts = ids
      .map((id) => (id === opened.id ? opened : resolvePost(id, myPosts, deleted)))
      .filter((post): post is FeedPost => post !== undefined)
      .filter(
        (post) =>
          post.id === opened.id ||
          (!hidden[post.id] && !blocked[post.authorId] && post.status !== 'removed'),
      );
    return posts.some((post) => post.id === opened.id) ? posts : [opened];
  }, [overlay.sequence, overlay.fromProfile, opened, myPosts, deleted, hidden, blocked]);
}
