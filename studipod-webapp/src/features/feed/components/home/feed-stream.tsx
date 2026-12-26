'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { getFeedApi } from '../../api';
import { useHomeFeedQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { SuggestionsStrip } from '../people/suggestions';
import { EndOfFeed, LoadingMore, useLiveFeedEnd } from './feed-end';
import { visibleFeedPosts } from './feed-filters';
import { FeedPostSlot } from './feed-post-slot';
import { NewPostsPill } from './new-posts-pill';
import { PostingPausedNotice, VerifyEmailNotice } from './posting-notices';
import { scrollFeedToTop } from './scroll';
import { StoriesTray } from '../stories/stories-tray';

/** How often the Feed asks whether anything new was posted. */
export const NEW_POSTS_POLL_MS = 60_000;

/**
 * "3 new posts": counts posts that went live since the Feed loaded, once a
 * minute. Show reloads the Feed and starts counting again from then.
 */
function useLiveNewPosts(isReady: boolean, refetch: () => unknown) {
  const [since, setSince] = useState<string | null>(null);
  // Counting starts once the Feed first loads (set while rendering, once).
  if (isReady && since === null) setSince(new Date().toISOString());
  const query = useQuery({
    queryKey: ['feed', 'new', since],
    queryFn: () => getFeedApi().newCount(since ?? ''),
    enabled: since !== null,
    refetchInterval: NEW_POSTS_POLL_MS,
    refetchIntervalInBackground: false,
  });
  return {
    count: query.data?.count ?? 0,
    show: () => {
      setSince(new Date().toISOString());
      void refetch();
    },
  };
}

type FeedStreamProps = {
  /** Shows "Verify your email" or the pause notice from the API (posting status). */
  posting: { state: 'allowed' | 'verifyEmail' | 'paused' | 'offline'; pausedUntil: string };
  /** Set while posting is closed: explains why instead of opening New post. */
  onPostingBlocked: (() => void) | null;
  /** Back to top: scrolls up and moves focus to the page title. */
  onBackToTop: () => void;
};

/**
 * The Feed itself (design "Feed, Home"): Stories, any notice about posting, then the posts
 * (yours from this visit first), with Suggested for you after the first post on tablet and
 * phone, and "Loading more" then "You’ve seen everything" at the end.
 */
export function FeedStream({ posting, onPostingBlocked, onBackToTop }: FeedStreamProps) {
  const t = useTranslations('Feed.Home');
  const home = useHomeFeedQuery();
  // The latest of each post (counts change as you comment and share): feed-cache's copy.
  const cached = useFeedCache((state) => state.posts);
  const livePosts = useMemo(
    () =>
      (home.data?.pages.flatMap((page) => page.posts) ?? []).map((post) => cached[post.id] ?? post),
    [home.data, cached],
  );
  const liveEnd = useLiveFeedEnd(home, livePosts.length > 0);
  const fresh = useLiveNewPosts(home.isSuccess, () => home.refetch());
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  const notInterested = useFeedStore((state) => state.notInterested);
  const muted = useFeedStore((state) => state.muted);
  const blocked = useFeedStore((state) => state.blocked);
  const { state: endState, markerRef } = liveEnd;

  // Your posts that the Feed hasn't reloaded yet go first (just shared).
  const loadedIds = new Set(livePosts.map((post) => post.id));
  const shared = myPosts.filter((post) => !loadedIds.has(post.id));
  const entering = new Set(shared.map((post) => post.id));
  const posts = visibleFeedPosts(shared, livePosts, {
    deleted,
    notInterested,
    muted,
    blocked,
  });

  // Opened from the Feed, the viewer moves through the Feed's posts in this order.
  const sequence = posts.filter((post) => post.status !== 'removed').map((post) => post.id);

  return (
    <>
      {fresh.count > 0 ? (
        <NewPostsPill
          posts={[]}
          count={fresh.count}
          onShow={() => {
            scrollFeedToTop();
            fresh.show();
          }}
        />
      ) : null}
      <StoriesTray
        isPostingBlocked={onPostingBlocked !== null}
        onPostingBlocked={() => onPostingBlocked?.()}
      />
      {posting.state === 'verifyEmail' ? <VerifyEmailNotice /> : null}
      {posting.state === 'paused' ? <PostingPausedNotice until={posting.pausedUntil} /> : null}
      <h2 className="sr-only">{t('posts')}</h2>
      {posts.map((post, index) => (
        <div key={post.id} className="contents">
          <FeedPostSlot
            post={post}
            isPriority={index === 0}
            isNew={entering.has(post.id)}
            sequence={sequence}
          />
          {index === 0 ? (
            <div className="xl:hidden">
              <SuggestionsStrip />
            </div>
          ) : null}
        </div>
      ))}
      <div ref={markerRef} aria-hidden className="-mt-2 h-px md:-mt-5" />
      {endState === 'loading' ? <LoadingMore /> : null}
      {endState === 'end' ? (
        <div className="max-md:pb-4">
          <EndOfFeed onBackToTop={onBackToTop} />
        </div>
      ) : null}
    </>
  );
}
