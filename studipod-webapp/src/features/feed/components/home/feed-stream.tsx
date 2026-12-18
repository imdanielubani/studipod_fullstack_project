'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { getFeedApi, isFeedLive } from '../../api';
import { useHomeFeedQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { FEED_POSTS } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { SuggestionsStrip } from '../people/suggestions';
import { ComposerRow } from './composer-row';
import { EndOfFeed, LoadingMore, useFeedEnd, useLiveFeedEnd } from './feed-end';
import { NEW_POSTS, REVIEW_POST, sharedThisVisit, visibleFeedPosts } from './feed-home-sample';
import { FeedPostSlot } from './feed-post-slot';
import type { FeedPreview } from './feed-preview';
import { NewPostsPill } from './new-posts-pill';
import { PartnerReels } from './partner-reels';
import { PostingPausedNotice, VerifyEmailNotice } from './posting-notices';
import { scrollFeedToTop } from './scroll';

/** The sample posts for a preview: your post under review first, or Chidi's edited. */
function samplePosts(view: FeedPreview): readonly FeedPost[] {
  if (view === 'inReview') return [REVIEW_POST, ...FEED_POSTS];
  if (view === 'newPosts') {
    const [first, ...rest] = FEED_POSTS;
    return first ? [{ ...first, isEdited: true }, ...rest] : FEED_POSTS;
  }
  return FEED_POSTS;
}

/** How often the Feed asks whether anything new was posted. */
export const NEW_POSTS_POLL_MS = 60_000;

/**
 * "3 new posts" with the API: counts posts that went live since the Feed loaded, once a
 * minute. Show reloads the Feed and starts counting again from then.
 */
function useLiveNewPosts(isReady: boolean, refetch: () => unknown) {
  const [since, setSince] = useState<string | null>(null);
  // Counting starts once the Feed first loads (set while rendering, once).
  if (isReady && since === null) setSince(new Date().toISOString());
  const query = useQuery({
    queryKey: ['feed', 'new', since],
    queryFn: () => getFeedApi().newCount(since ?? ''),
    enabled: isFeedLive() && since !== null,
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
  view: FeedPreview;
  /** Shows "Verify your email" or the pause notice from the API (posting status). */
  posting?: { state: 'allowed' | 'verifyEmail' | 'paused' | 'offline'; pausedUntil: string };
  /** Set while posting is closed: explains why instead of opening New post. */
  onPostingBlocked: (() => void) | null;
  /** Back to top: scrolls up and moves focus to the page title. */
  onBackToTop: () => void;
};

/**
 * The Feed itself (design "Feed, Home"): Partner reels, any notice about posting, the
 * composer, then the posts (yours from this visit first), with Suggested for you after the
 * first post on tablet and phone, and "Loading more" then "You’ve seen everything" at the end.
 */
export function FeedStream({ view, posting, onPostingBlocked, onBackToTop }: FeedStreamProps) {
  const t = useTranslations('Feed.Home');
  const isLive = isFeedLive();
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
  const [hasShownNew, setHasShownNew] = useState(false);
  const sampleEnd = useFeedEnd(view === 'endOfFeed' ? 'loading' : 'idle');
  const { state: endState, markerRef } = isLive ? liveEnd : sampleEnd;

  const hasNewPosts = view === 'newPosts' && !hasShownNew;
  const arrived = view === 'newPosts' && hasShownNew ? NEW_POSTS : [];
  // With the API, your posts that the Feed hasn't reloaded yet go first (just shared).
  const loadedIds = new Set(livePosts.map((post) => post.id));
  const shared = isLive
    ? myPosts.filter((post) => !loadedIds.has(post.id))
    : sharedThisVisit(myPosts);
  const entering = new Set([...shared, ...arrived].map((post) => post.id));
  const posts = visibleFeedPosts([...shared, ...arrived], isLive ? livePosts : samplePosts(view), {
    deleted,
    notInterested,
    muted,
    blocked,
  });

  // Opened from the Feed, the viewer moves through the Feed's posts in this order.
  const sequence = posts.filter((post) => post.status !== 'removed').map((post) => post.id);

  const showNewPosts = () => {
    scrollFeedToTop();
    setHasShownNew(true);
  };

  return (
    <>
      {hasNewPosts ? <NewPostsPill posts={NEW_POSTS} onShow={showNewPosts} /> : null}
      {isLive && fresh.count > 0 ? (
        <NewPostsPill
          posts={[]}
          count={fresh.count}
          onShow={() => {
            scrollFeedToTop();
            fresh.show();
          }}
        />
      ) : null}
      <PartnerReels
        isPostingBlocked={onPostingBlocked !== null}
        onPostingBlocked={() => onPostingBlocked?.()}
        // Just after posting, the Feed opens on your post: the row is left out (tablet keeps it).
        className={view === 'inReview' ? 'max-md:hidden lg:hidden' : undefined}
      />
      {view === 'verifyEmail' || posting?.state === 'verifyEmail' ? <VerifyEmailNotice /> : null}
      {view === 'cantPost' || posting?.state === 'paused' ? (
        <PostingPausedNotice until={posting?.pausedUntil} />
      ) : (
        <ComposerRow onBlocked={onPostingBlocked} />
      )}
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
