'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { FULL_STATE } from '@/features/app-shell/components/page-states';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { MY_EXAMS } from '../../lib/sample-feed';
import { EmptyIllustration } from './empty-illustration';
import { REMOVED_SAMPLE } from './feed-home-sample';
import type { FeedEmptyKind } from './feed-preview';
import { OfflineBanner, useLongDate } from './posting-notices';

const STATE_CARD =
  'flex flex-col items-center justify-center gap-3 bg-surface px-5 py-10 text-center md:rounded-2xl md:border md:border-line';
const PRIMARY = cn(buttonVariants({ size: 'md' }), 'h-12 w-full gap-2 md:h-10 md:w-auto');

/** "We couldn’t load the feed" with Try again (design "Feed / Error"). */
export function FeedError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Feed.States');
  return (
    <section
      role="alert"
      className={cn(STATE_CARD, FULL_STATE, 'animate-pop border-y border-line')}
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="alert" size={22} />
      </span>
      <h2 className="text-h4 font-semibold text-fg">{t('errorTitle')}</h2>
      <p className="max-w-[400px] text-body-md text-fg-secondary">{t('errorBody')}</p>
      <Button size="md" onClick={onRetry} className="mt-1 h-9 w-auto px-4">
        {t('tryAgain')}
      </Button>
    </section>
  );
}

/** "This post isn’t available" with Back to feed (design "Feed / Post not available"). */
export function PostNotAvailable() {
  const t = useTranslations('Feed.States');
  return (
    <div className="flex flex-1 flex-col gap-4 md:gap-3">
      <BackToFeed />
      <section className={cn(STATE_CARD, FULL_STATE, 'flex-1 animate-pop')}>
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-full bg-subtle text-icon-strong"
        >
          <ShellIcon name="eye-off" size={22} />
        </span>
        <h1 className="text-h4 font-semibold text-fg">{t('notAvailableTitle')}</h1>
        <p className="max-w-[440px] text-body-md text-fg-secondary">{t('notAvailableBody')}</p>
        <Link href={FEED_ROUTES.feed} className={cn(PRIMARY, 'mt-1')}>
          {t('backToFeed')}
        </Link>
      </section>
    </div>
  );
}

function BackToFeed() {
  const t = useTranslations('Feed.States');
  return (
    <Link
      href={FEED_ROUTES.feed}
      className="inline-flex w-fit items-center gap-1.5 rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
    >
      <ShellIcon name="chev-left" size={16} />
      {t('backToFeed')}
    </Link>
  );
}

/** "Your post was removed": when, why, what it said, and Contact support (design 573:37598). */
export function RemovedPostPage() {
  const t = useTranslations('Feed.States');
  const longDate = useLongDate();
  return (
    <div className="flex w-full flex-col gap-3 lg:mx-auto lg:max-w-[640px]">
      <BackToFeed />
      <section
        aria-labelledby="removed-title"
        className="flex animate-pop flex-col gap-4 bg-surface p-4 md:rounded-2xl md:border md:border-line md:p-6"
      >
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-full bg-danger-bg text-icon-danger"
        >
          <ShellIcon name="eye-off" size={22} />
        </span>
        <h1 id="removed-title" className="text-h3 font-semibold text-fg">
          {t('removedTitle')}
        </h1>
        <p className="text-body-md text-fg-secondary">
          {t('removedBody', { date: longDate(REMOVED_SAMPLE.removedOn) })}
        </p>
        <div className="flex flex-col gap-1 rounded-xl bg-subtle px-3.5 py-3">
          <p className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-secondary uppercase">
            {t('reason')}
          </p>
          <p className="text-body-md font-medium text-fg">{REMOVED_SAMPLE.reason}</p>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border border-line px-3.5 py-3">
          <p className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-secondary uppercase">
            {t('yourPost')}
          </p>
          <p className="text-body-md text-fg">{REMOVED_SAMPLE.excerpt}</p>
        </div>
        <Link
          href={SHELL_ROUTES.help}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'md' }),
            'h-12 w-full md:h-10 md:w-fit',
          )}
        >
          {t('contactSupport')}
        </Link>
      </section>
    </div>
  );
}

type EmptyContent = {
  art: Parameters<typeof EmptyIllustration>[0]['kind'];
  title: string;
  body: string;
  action: ReactNode;
};

/** The empty Feed's words and its one action, by kind. */
function useEmptyContent(kind: FeedEmptyKind, onRetry: () => void): EmptyContent {
  const t = useTranslations('Feed.Empty');
  const open = useFeedUi((state) => state.open);
  const exam = MY_EXAMS[0] ?? '';
  switch (kind) {
    case 'noPosts':
      return {
        art: 'posts',
        title: t('noPostsTitle', { exam }),
        body: t('noPostsBody', { exam }),
        action: (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => open({ kind: 'composer', mode: 'post' })}
            className={cn(PRIMARY, 'cursor-pointer')}
          >
            <ShellIcon name="plus" size={18} />
            {t('writeFirst')}
          </button>
        ),
      };
    case 'caughtUp':
      return {
        art: 'caughtUp',
        title: t('caughtUpTitle'),
        body: t('caughtUpBody'),
        action: (
          <Link href={FEED_ROUTES.suggested} className={PRIMARY}>
            {t('findPeople')}
          </Link>
        ),
      };
    case 'noExam':
      return {
        art: 'exam',
        title: t('noExamTitle'),
        body: t('noExamBody'),
        action: (
          <Link href={SHELL_ROUTES.examDirectory} className={PRIMARY}>
            <ShellIcon name="search" size={18} />
            {t('openDirectory')}
          </Link>
        ),
      };
    case 'offlineEmpty':
      return {
        art: 'offline',
        title: t('offlineTitle'),
        body: t('offlineBody'),
        action: (
          <button type="button" onClick={onRetry} className={cn(PRIMARY, 'cursor-pointer')}>
            <ShellIcon name="refresh" size={18} />
            {t('tryAgain')}
          </button>
        ),
      };
  }
}

/**
 * Full-page empty states (design 20B section 5): no posts for your exam yet, all caught up,
 * no exam added, and offline with nothing saved. One card fills the page in place of the
 * reels, composer and posts.
 */
export function FeedEmptyState({ kind, onRetry }: { kind: FeedEmptyKind; onRetry: () => void }) {
  const t = useTranslations('Feed.Empty');
  const content = useEmptyContent(kind, onRetry);
  return (
    <div className="flex flex-1 flex-col gap-4 max-md:gap-0">
      {kind === 'offlineEmpty' ? (
        <OfflineBanner text={t('offlineBanner')} short={t('offlineBannerShort')} />
      ) : null}
      <section
        aria-labelledby="feed-empty-title"
        className={cn(
          STATE_CARD,
          FULL_STATE,
          'flex-1 gap-4 py-12 max-md:px-4 max-md:pt-16 max-md:pb-8',
        )}
      >
        <EmptyIllustration kind={content.art} />
        <div className="flex max-w-[460px] animate-enter flex-col items-center gap-2">
          <h2 id="feed-empty-title" className="text-h3 font-semibold text-fg">
            {content.title}
          </h2>
          <p className="text-body-md text-fg-secondary">{content.body}</p>
        </div>
        <div className="flex w-full animate-enter justify-center [&>*]:max-md:h-11">
          {content.action}
        </div>
      </section>
    </div>
  );
}

/**
 * No posts for your exam yet, inside the Feed column (design 20B section 5, first frame): the
 * composer and suggestions stay, and this card takes the place of the posts.
 */
export function FeedColumnEmpty() {
  const t = useTranslations('Feed.Empty');
  const open = useFeedUi((state) => state.open);
  const exam = MY_EXAMS[0] ?? '';
  return (
    <section
      aria-labelledby="feed-column-empty-title"
      className={cn(STATE_CARD, 'flex-1 gap-3 px-6 py-12 max-md:pt-16 md:min-h-[668px] md:px-4')}
    >
      <span className="grid size-14 animate-pop place-items-center rounded-full bg-brand-soft text-icon-brand">
        <ShellIcon name="feed" size={28} />
      </span>
      <h2 id="feed-column-empty-title" className="animate-enter text-h4 font-semibold text-fg">
        {t('noPostsTitle', { exam })}
      </h2>
      <p className="max-w-[420px] animate-enter text-body-md text-fg-secondary">
        {t('noPostsInlineBody')}
      </p>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => open({ kind: 'composer', mode: 'post' })}
        className={cn(PRIMARY, 'animate-enter cursor-pointer max-md:h-11 max-md:w-auto')}
      >
        <ShellIcon name="plus" size={18} />
        {t('writeFirst')}
      </button>
    </section>
  );
}
