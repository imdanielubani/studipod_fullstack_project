'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES } from '../../lib/feed-routes';
import type { FeedPost } from '../../lib/types';
import { PostCard } from '../post/post-card';
import { HiddenPostNotice } from '../safety/hidden-post';
import { ReviewNotice } from './posting-notices';

/** Hiding a post folds the card away over 220ms before the "Post hidden" row takes its place. */
const COLLAPSE_MS = 220;

const REMOVED_HREF = `${FEED_ROUTES.feed}?preview=removed` as Route;

/** Your own post an admin removed: a short card in its place, with a link to why. */
function RemovedInline() {
  const t = useTranslations('Feed.Home.removedInline');
  return (
    <section
      aria-label={t('title')}
      className="flex items-start gap-3 border-y border-line bg-surface p-4 md:rounded-2xl md:border"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="eye-off" size={20} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{t('title')}</p>
        <p className="text-[13px] leading-[18px] text-fg-secondary">{t('body')}</p>
      </div>
      <Link
        href={REMOVED_HREF}
        className="shrink-0 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('seeWhy')}
      </Link>
    </section>
  );
}

type FeedPostSlotProps = {
  post: FeedPost;
  isPriority?: boolean;
  /** Posts you shared during this visit rise in (8px over 240ms). */
  isNew?: boolean;
  /** The Feed's posts in order, for the viewer to move through. */
  sequence?: readonly string[];
};

/**
 * One place in the feed: the post card, or the "Post hidden" row once you hide it (the card
 * fades and shrinks away first, and Undo brings it back the same way). Your own post waiting
 * for review has the notice above it; one an admin removed shows a short card instead.
 */
export function FeedPostSlot({ post, isPriority, isNew, sequence }: FeedPostSlotProps) {
  const isHidden = useFeedStore((state) => !!state.hidden[post.id]);
  const target = isHidden ? 'notice' : 'post';
  const [shown, setShown] = useState<'notice' | 'post'>(target);
  const isLeaving = shown !== target;
  // After a hide or an Undo the new content grows in; on first render it just appears.
  const [hasSwapped, setHasSwapped] = useState(false);

  useEffect(() => {
    if (!isLeaving) return undefined;
    const timer = window.setTimeout(() => {
      setShown(target);
      setHasSwapped(true);
    }, COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [isLeaving, target]);

  if (post.status === 'removed') return <RemovedInline />;

  return (
    <div
      className={cn(
        'flex flex-col gap-2 transition-[opacity,transform] duration-[220ms] ease-out md:gap-5',
        isLeaving ? 'scale-[0.98] opacity-0' : 'scale-100 opacity-100',
        isNew && 'animate-enter',
      )}
    >
      {shown === 'notice' ? (
        <div key="notice" className={cn(hasSwapped && 'animate-pop')}>
          <HiddenPostNotice post={post} />
        </div>
      ) : (
        <div key="post" className={cn('flex flex-col gap-2 md:gap-5', hasSwapped && 'animate-pop')}>
          {post.status === 'inReview' ? <ReviewNotice /> : null}
          <PostCard post={post} isPriority={isPriority} sequence={sequence} />
        </div>
      )}
    </div>
  );
}
