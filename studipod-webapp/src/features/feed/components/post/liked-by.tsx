'use client';

import { Deferred } from '@/components/ui/deferred';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { useLikersQuery } from '../../hooks/use-feed-queries';
import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { FEED_PEOPLE, feedPerson, findFeedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPerson, FeedPost } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { FeedSpinner } from '../home/feed-end';
import { closeOverlay, useOverlaySnapshot } from './overlay-return';
import { useFeedPost } from './post-lookup';

/** Rows shown before "Show 18 more". */
const FIRST_ROWS = 6;

/**
 * Who liked a post, as far as the sample knows them: the person named in "Liked by …" first,
 * then other people on StudiPod, never the author or anyone you blocked. You come first
 * when you liked it.
 */
export function likersOf(
  post: FeedPost,
  count: number,
  isLiked: boolean,
  blocked: Readonly<Record<string, true>>,
): FeedPerson[] {
  const named = post.likedById ? findFeedPerson(post.likedById) : undefined;
  const others = FEED_PEOPLE.filter(
    (person) => person.id !== ME_ID && person.id !== post.authorId && person.id !== named?.id,
  );
  const people = [...(named ? [named] : []), ...others].filter((person) => !blocked[person.id]);
  const othersCount = Math.max(0, count - (isLiked ? 1 : 0));
  return [...(isLiked ? [feedPerson(ME_ID)] : []), ...people.slice(0, othersCount)];
}

function PersonAction({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.LikedBy');
  const isRequested = useFeedStore((state) => !!state.requested[person.id]);
  const requestPartner = useFeedStore((state) => state.requestPartner);
  const cancelRequest = useFeedStore((state) => state.cancelRequest);

  if (person.relationship === 'you') return null;
  if (person.relationship === 'partner') {
    return (
      <PrefetchLink
        href={SHELL_ROUTES.messages}
        onClick={() => closeOverlay({ isFinal: true })}
        aria-label={t('messageName', { name: person.name })}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-[92px]')}
      >
        {t('message')}
      </PrefetchLink>
    );
  }
  if (isRequested || person.relationship === 'requested') {
    return (
      <Button
        variant="secondary"
        size="sm"
        aria-label={t('cancelRequest', { name: person.name })}
        onClick={() => cancelRequest(person.id)}
        disabled={person.relationship === 'requested'}
        className="w-[92px] animate-fade-in"
      >
        {t('requested')}
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      aria-label={t('followName', { name: person.name })}
      onClick={() => requestPartner(person.id)}
      className="w-[92px] bg-brand-soft text-link shadow-none hover:bg-brand-soft/70"
    >
      {t('follow')}
    </Button>
  );
}

function LikerRow({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.LikedBy');
  const isYou = person.relationship === 'you';
  const detail = isYou
    ? t('yourDetail')
    : person.relationship === 'partner'
      ? t('partner')
      : t('detail', { profession: person.profession, exam: person.exam });
  return (
    <li className="flex min-h-14 animate-enter items-center gap-3">
      <FeedAvatar person={person} size={40} />
      <div className="flex min-w-0 flex-1 flex-col">
        {isYou ? (
          <span className="truncate text-body-md font-medium text-fg">{t('you')}</span>
        ) : (
          <PrefetchLink
            href={profileHref(person.id)}
            onClick={() => closeOverlay({ isFinal: true })}
            className="w-fit truncate rounded-sm text-body-md font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {person.name}
          </PrefetchLink>
        )}
        <span className="truncate text-caption text-fg-secondary">{detail}</span>
      </div>
      <PersonAction person={person} />
    </li>
  );
}

/**
 * With the API: the people who liked it, newest first, as the server lists them (`me` as you
 * like or unlike it now), and more pages on Show more.
 */
function useLiveLikers(post: FeedPost, isLiked: boolean, blocked: Readonly<Record<string, true>>) {
  const query = useLikersQuery(post.id, isFeedLive());
  const loaded = query.data?.pages.flatMap((page) => page.people) ?? [];
  const others = loaded.filter((person) => person.id !== ME_ID && !blocked[person.id]);
  return {
    people: [...(isLiked ? [feedPerson(ME_ID)] : []), ...others],
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    hasMore: query.hasNextPage,
    loadMore: () => void query.fetchNextPage(),
  };
}

/** Rows are at least 56px with 4px between; the list scrolls past 440px. */
function rowsHeight(count: number): number {
  return Math.min(count * 60 - 4, 440);
}

function LikedByContent({ post, titleId }: { post: FeedPost; titleId: string }) {
  const t = useTranslations('Feed.LikedBy');
  const likes = useFeedStore((state) => state.likes);
  const blocked = useFeedStore((state) => state.blocked);
  const [isShowingAll, setIsShowingAll] = useState(false);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);
  const live = useLiveLikers(post, isLiked, blocked);
  const isLive = isFeedLive();
  const people = isLive ? live.people : likersOf(post, count, isLiked, blocked);
  const shown = isShowingAll ? people : people.slice(0, FIRST_ROWS);
  const hidden = isLive
    ? Math.max(people.length - shown.length, live.hasMore ? count - shown.length : 0)
    : people.length - shown.length;
  const showMore = () => {
    setIsShowingAll(true);
    if (isLive && live.hasMore) live.loadMore();
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title', { count })}
        </h2>
        <button
          type="button"
          onClick={() => closeOverlay()}
          aria-label={t('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>
      {isLive && live.isLoading ? (
        <FeedSpinner label={t('loading')} />
      ) : people.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-8 text-center">
          <ShellIcon name="heart" size={28} className="mb-2 text-icon" />
          <p className="text-body-md font-medium text-fg">{t('emptyTitle')}</p>
          <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
        </div>
      ) : (
        // The rows follow a frame after the popup (in a space as tall), so it opens at once.
        <Deferred
          fallback={
            <div aria-hidden className="shrink-0" style={{ height: rowsHeight(shown.length) }} />
          }
        >
          <ul className="-mx-1 flex max-h-[min(440px,60dvh)] flex-col gap-1 overflow-y-auto px-1">
            {shown.map((person) => (
              <LikerRow key={person.id} person={person} />
            ))}
          </ul>
        </Deferred>
      )}
      {hidden > 0 ? (
        <button
          type="button"
          onClick={showMore}
          className="w-fit cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('showMore', { count: hidden })}
        </button>
      ) : null}
    </>
  );
}

/**
 * Liked by (design "Liked by (popup)", a sheet on phones): "Liked by 24 people", then each
 * person with Message for partners, or Follow, which sends a partner request and turns into
 * Requested. Six rows first, then "Show 18 more".
 */
export function LikedByOverlay() {
  const titleId = useId();
  const { overlay, shown } = useOverlaySnapshot('likedBy');
  const post = useFeedPost(shown?.postId ?? '');
  return (
    <Dialog
      open={!!overlay}
      labelledBy={titleId}
      onDismiss={() => closeOverlay()}
      isSheetOnPhone
      className="md:w-[440px]"
    >
      {post ? (
        <LikedByContent key={post.id} post={post} titleId={titleId} />
      ) : (
        <h2 id={titleId} className="sr-only" />
      )}
    </Dialog>
  );
}
