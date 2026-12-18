'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useFeedStore } from '../../lib/feed-store';
import { FEED_POSTS } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { SuggestionsStrip } from '../people/suggestions';
import { ComposerRow } from './composer-row';
import { EndOfFeed, LoadingMore, useFeedEnd } from './feed-end';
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

type FeedStreamProps = {
  view: FeedPreview;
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
export function FeedStream({ view, onPostingBlocked, onBackToTop }: FeedStreamProps) {
  const t = useTranslations('Feed.Home');
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  const notInterested = useFeedStore((state) => state.notInterested);
  const muted = useFeedStore((state) => state.muted);
  const blocked = useFeedStore((state) => state.blocked);
  const [hasShownNew, setHasShownNew] = useState(false);
  const { state: endState, markerRef } = useFeedEnd(view === 'endOfFeed' ? 'loading' : 'idle');

  const hasNewPosts = view === 'newPosts' && !hasShownNew;
  const arrived = view === 'newPosts' && hasShownNew ? NEW_POSTS : [];
  const shared = sharedThisVisit(myPosts);
  const entering = new Set([...shared, ...arrived].map((post) => post.id));
  const posts = visibleFeedPosts([...shared, ...arrived], samplePosts(view), {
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
      <PartnerReels
        isPostingBlocked={onPostingBlocked !== null}
        onPostingBlocked={() => onPostingBlocked?.()}
        // Just after posting, the Feed opens on your post: the row is left out (tablet keeps it).
        className={view === 'inReview' ? 'max-md:hidden lg:hidden' : undefined}
      />
      {view === 'verifyEmail' ? <VerifyEmailNotice /> : null}
      {view === 'cantPost' ? <PostingPausedNotice /> : <ComposerRow onBlocked={onPostingBlocked} />}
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
