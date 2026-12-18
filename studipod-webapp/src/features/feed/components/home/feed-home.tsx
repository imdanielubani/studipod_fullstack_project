'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';

import { isFeedLive } from '../../api';
import { useHomeFeedQuery } from '../../hooks/use-feed-queries';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { useEnsureFeedMe } from './feed-me';
import { SuggestionsRail } from '../people/suggestions';
import { ComposerRow } from './composer-row';
import { FeedSkeleton } from './feed-skeleton';
import {
  FeedColumnEmpty,
  FeedEmptyState,
  FeedError,
  PostNotAvailable,
  RemovedPostPage,
} from './feed-states';
import { FeedStream } from './feed-stream';
import { emptyKindOf, postingStateOf, type FeedPreview } from './feed-preview';
import { OfflineBanner, useFeedPosting, usePostingGate } from './posting-notices';
import { QuickMenu } from './quick-menu';
import { scrollFeedToTop } from './scroll';

/** After Try again the sample shows the skeleton this long, then the Feed. */
const RETRY_MS = 300;

/** The phone bar: Feed with Back to Home, the tab bar, and Search (no Search on a removed post). */
function useFeedPhoneHeader(view: FeedPreview) {
  const t = useTranslations('Feed');
  const tHome = useTranslations('Feed.Home');
  const isRemoved = view === 'removed';
  // A post's own page (removed, or no longer there): its own title, back to the Feed, no Search.
  const isPostPage = isRemoved || view === 'postNotAvailable';
  const trailing = useMemo(
    () =>
      isPostPage ? undefined : (
        <Link
          href={FEED_ROUTES.search}
          aria-label={tHome('search')}
          className="grid size-11 shrink-0 place-items-center rounded-full text-icon-strong transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle"
        >
          <ShellIcon name="search" size={22} />
        </Link>
      ),
    [isPostPage, tHome],
  );
  usePhonePageHeader({
    title: isRemoved ? t('States.removedBar') : isPostPage ? t('States.postBar') : t('title'),
    backHref: isPostPage ? FEED_ROUTES.feed : SHELL_ROUTES.home,
    hasTabBar: true,
    trailing,
  });
}

/** Two columns from 1280px: the feed (640) and Suggested for you (300, 340 from 1440px). */
function WithRail({ children, hasRail }: { children: ReactNode; hasRail: boolean }) {
  return (
    <div className="mx-auto flex w-full max-w-[714px] flex-1 items-start justify-center gap-6 min-[1440px]:gap-10 xl:max-w-none">
      <div className="flex w-full min-w-0 flex-1 flex-col gap-2 self-stretch max-md:-mx-4 max-md:w-auto md:gap-5 xl:max-w-[640px]">
        {children}
      </div>
      {hasRail ? (
        <aside className="sticky top-2 hidden w-[300px] shrink-0 min-[1440px]:w-[340px] xl:block">
          <SuggestionsRail />
        </aside>
      ) : null}
    </div>
  );
}

/**
 * The Feed home (design 20B · Feed, "Feed, Home" and every state in sections 1 and 5). Runs on
 * the sample posts and the in-memory Feed stores; `preview` picks a state from the design.
 * Tablet and desktop: the title and line under it, then the feed with Suggested for you
 * beside it from 1280px. Phones: the shell's bar says Feed, with Back, Search and the tab bar.
 */
/**
 * The Quick button shows over the working Feed only (design 20B, section 1): not while it
 * loads or failed, nor beside a notice that you cannot post (offline, email not verified, a
 * post in review, posting paused) or the end of the feed.
 */
function hasQuickButton(view: FeedPreview): boolean {
  return (
    view === 'default' || view === 'newPosts' || view === 'quickMenu' || view === 'noPostsInline'
  );
}

/**
 * With the API, the state the Feed is in: loading, failed (nothing to show), empty (no posts
 * yet, or no exam in My exams) or the Feed. A `?preview=` other than default still wins.
 */
function useLiveView(view: FeedPreview, hasExams: boolean): FeedPreview {
  const home = useHomeFeedQuery();
  const hasOwnPosts = useFeedStore((state) => state.myPosts.length > 0);
  if (!isFeedLive() || view !== 'default') return view;
  if (home.isPending) return 'loading';
  const isEmpty = !(home.data?.pages[0]?.posts.length ?? 0) && !hasOwnPosts;
  if (home.isError && isEmpty) return 'error';
  if (isEmpty) return hasExams ? 'noPostsInline' : 'noExam';
  return view;
}

export function FeedHome({ preview = 'default' }: { preview?: FeedPreview }) {
  const t = useTranslations('Feed');
  const [chosenView, setView] = useState<FeedPreview>(preview);
  const [isRetrying, setIsRetrying] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const home = useHomeFeedQuery();
  const posting = useFeedPosting(postingStateOf(chosenView));
  const view = useLiveView(chosenView, posting.hasExams);
  const onPostingBlocked = usePostingGate(posting.state, posting.pausedUntil);
  useEnsureFeedMe(posting.exam);
  useFeedPhoneHeader(view);

  useEffect(() => {
    if (!isRetrying) return undefined;
    const timer = window.setTimeout(() => {
      setIsRetrying(false);
      setView('default');
    }, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [isRetrying]);

  const retry = () => {
    if (isFeedLive()) void home.refetch();
    else setIsRetrying(true);
  };
  const backToTop = () => {
    scrollFeedToTop();
    titleRef.current?.focus({ preventScroll: true });
  };

  if (view === 'postNotAvailable') return <PostNotAvailable />;
  if (view === 'removed') return <RemovedPostPage />;

  const emptyKind = isRetrying ? null : emptyKindOf(view);
  const isLoading = isRetrying || view === 'loading' || (view === 'error' && home.isFetching);

  return (
    <section
      aria-labelledby="feed-title"
      className="flex flex-1 flex-col gap-4 max-md:-mt-4 max-md:pb-4 md:gap-5"
    >
      <header className="flex flex-col gap-1 max-md:sr-only">
        <h1
          id="feed-title"
          ref={titleRef}
          tabIndex={-1}
          className="text-h1 font-bold text-fg focus:outline-none"
        >
          {t('title')}
        </h1>
        <p className="text-body-md text-fg-secondary">{t('subtitle')}</p>
      </header>
      {view === 'offline' && !isRetrying ? (
        <OfflineBanner text={t('Home.offline.banner')} short={t('Home.offline.bannerShort')} />
      ) : null}
      {emptyKind ? (
        <FeedEmptyState kind={emptyKind} onRetry={retry} />
      ) : (
        <WithRail hasRail>
          {isLoading ? <FeedSkeleton /> : null}
          {!isLoading && view === 'error' ? (
            <>
              <ComposerRow onBlocked={onPostingBlocked} />
              <FeedError onRetry={retry} />
            </>
          ) : null}
          {!isLoading && view === 'noPostsInline' ? (
            <>
              <ComposerRow onBlocked={onPostingBlocked} />
              <FeedColumnEmpty />
            </>
          ) : null}
          {!isLoading && view !== 'error' && view !== 'noPostsInline' ? (
            <FeedStream
              view={view}
              posting={isFeedLive() ? posting : undefined}
              onPostingBlocked={onPostingBlocked}
              onBackToTop={backToTop}
            />
          ) : null}
        </WithRail>
      )}
      {hasQuickButton(view) && !isLoading && posting.state === 'allowed' ? (
        <QuickMenu isInitiallyOpen={preview === 'quickMenu'} onPostingBlocked={onPostingBlocked} />
      ) : null}
    </section>
  );
}
