'use client';

import { useEffect, useMemo } from 'react';

import type { GridItem } from '@/features/feed/components/profile/profile-grid';
import { FEED_ROUTES } from '@/features/feed/lib/feed-routes';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import {
  DISCOVER_REELS,
  FEED_POSTS,
  FEED_REELS,
  findPost,
  ME_ID,
  MY_REELS,
  PARTNER_REEL_EXTRAS,
  PROFILE_POSTS,
} from '@/features/feed/lib/sample-feed';
import type { FeedPost } from '@/features/feed/lib/types';

const OLDER_OWN_POSTS = PROFILE_POSTS.filter((post) => post.authorId === ME_ID);

/**
 * Your posts, newest first: what you share in the Feed during this visit (and edits to it),
 * then your older posts. Deleted posts leave straight away.
 */
export function useOwnPosts(): readonly FeedPost[] {
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  return useMemo(() => {
    const ids = new Set(myPosts.map((post) => post.id));
    return [...myPosts, ...OLDER_OWN_POSTS.filter((post) => !ids.has(post.id))].filter(
      (post) => !deleted[post.id],
    );
  }, [myPosts, deleted]);
}

const ALL_REELS = [...MY_REELS, ...FEED_REELS, ...PARTNER_REEL_EXTRAS, ...DISCOVER_REELS];

/** What you saved with the bookmark, posts and reels, in the order you saved them. */
export function useSavedItems(): readonly GridItem[] {
  const saved = useFeedStore((state) => state.saved);
  const myPosts = useFeedStore((state) => state.myPosts);
  return useMemo(
    () =>
      Object.keys(saved).flatMap((id): GridItem[] => {
        const post = myPosts.find((entry) => entry.id === id) ?? findPost(id);
        if (post) return [{ kind: 'post', post }];
        const reel = ALL_REELS.find((entry) => entry.id === id);
        return reel ? [{ kind: 'reel', reel, href: FEED_ROUTES.reels }] : [];
      }),
    [saved, myPosts],
  );
}

/** Posts `?preview=saved` bookmarks when nothing is saved yet (design "Your profile (saved)"). */
const PREVIEW_SAVES = FEED_POSTS.slice(0, 5).map((post) => post.id);

export function useSeedSavedPreview(isOn: boolean): void {
  useEffect(() => {
    if (!isOn) return;
    const store = useFeedStore.getState();
    if (Object.keys(store.saved).length > 0) return;
    PREVIEW_SAVES.forEach((id) => store.toggleSave(id));
  }, [isOn]);
}
