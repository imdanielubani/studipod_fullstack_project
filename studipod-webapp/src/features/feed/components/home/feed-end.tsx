'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';

/** How long "Loading more posts" shows before the sample says there is nothing older. */
export const LOAD_MORE_MS = 300;

export type FeedEndState = 'idle' | 'loading' | 'end';

/**
 * Infinite-style loading at the bottom of the feed: when the end of the list comes into view
 * it loads more (briefly, on the sample) and then says you've seen everything. Returns the
 * state and a ref for the marker at the end of the list.
 */
export function useFeedEnd(initial: FeedEndState) {
  const [state, setState] = useState<FeedEndState>(initial);
  const markerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state !== 'idle') return undefined;
    const marker = markerRef.current;
    if (!marker || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setState('loading');
      },
      { rootMargin: '0px 0px 400px 0px' },
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [state]);

  useEffect(() => {
    if (state !== 'loading') return undefined;
    const timer = window.setTimeout(() => setState('end'), LOAD_MORE_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  return { state, markerRef };
}

type PagedQuery = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
};

/**
 * The same marker for the API's feed: when it comes into view the next page loads, and when
 * there is none left (and something was shown) it says you've seen everything.
 */
export function useLiveFeedEnd(query: PagedQuery, hasPosts: boolean) {
  const markerRef = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker || !hasNextPage || isFetchingNextPage) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage();
      },
      { rootMargin: '0px 0px 400px 0px' },
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const state: FeedEndState = isFetchingNextPage
    ? 'loading'
    : !hasNextPage && hasPosts
      ? 'end'
      : 'idle';
  return { state, markerRef };
}

/** A spinner that says what is loading to screen readers (comments, likes, a post). */
export function FeedSpinner({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center justify-center py-6', className)}>
      <span
        aria-hidden
        className="size-6 animate-spin rounded-full border-2 border-info-subtle border-t-action-primary motion-reduce:animate-none"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** "Loading more posts" with a spinner (design "Loading more"). */
export function LoadingMore() {
  const t = useTranslations('Feed.Home');
  return (
    <div role="status" className="flex animate-fade-in items-center justify-center gap-2.5 py-4">
      <span
        aria-hidden
        className="size-[18px] animate-spin rounded-full border-2 border-info-subtle border-t-action-primary motion-reduce:animate-none"
      />
      <span className="text-[13px] leading-[18px] text-fg-secondary">{t('loadingMore')}</span>
    </div>
  );
}

/** "You’ve seen everything" with Find people to follow and Back to top (design "End of feed"). */
export function EndOfFeed({ onBackToTop }: { onBackToTop: () => void }) {
  const t = useTranslations('Feed.Home.end');
  return (
    <section
      aria-labelledby="feed-end-title"
      className="mx-4 flex animate-enter flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-8 text-center md:mx-0"
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-full bg-success-bg text-icon-success"
      >
        <ShellIcon name="check-circle" size={24} />
      </span>
      <h2 id="feed-end-title" className="text-h4 font-semibold text-fg">
        {t('title')}
      </h2>
      <p className="max-w-[604px] text-[13px] leading-[18px] text-fg-secondary">{t('body')}</p>
      <div className="flex w-full flex-col gap-2 pt-1.5 md:w-auto md:flex-row">
        <Link
          href={FEED_ROUTES.suggested}
          className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'h-12 md:h-10')}
        >
          {t('findPeople')}
        </Link>
        <button
          type="button"
          onClick={onBackToTop}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'md' }),
            'h-12 cursor-pointer md:h-10',
          )}
        >
          {t('backToTop')}
        </button>
      </div>
    </section>
  );
}
