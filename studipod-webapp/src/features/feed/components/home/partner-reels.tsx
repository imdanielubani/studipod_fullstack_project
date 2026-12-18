'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { usePartnerReelsQuery } from '../../hooks/use-feed-queries';
import { isFresh } from '../../lib/expiry';
import { useFeedStore } from '../../lib/feed-store';
import { partnerReelsHref } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { FEED_REELS, feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPost, FeedReel } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { ReelPoster } from '../reels/reel-video';

const TILE =
  'relative h-[150px] w-24 shrink-0 snap-start overflow-hidden rounded-[14px] transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97]';

type YourReelTileProps = {
  /** Posting is paused or needs a verified email: the plus fades and the tile explains why. */
  isBlocked: boolean;
  onBlocked: () => void;
};

/** Your reels from the last 24 hours, newest first (the ones you shared in this visit). */
function useMyFreshReels(): readonly FeedPost[] {
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  return myPosts.filter((post) => {
    const media = post.media[0];
    return media?.kind === 'video' && !!media.isReel && !deleted[post.id] && isFresh(post);
  });
}

/**
 * Your reels from the last 24 hours as the viewer plays them, newest first: the ones you
 * shared in this visit, then (with the API) the ones the server has.
 */
function useYourReels(): { ids: readonly string[]; poster: string | null } {
  const shared = useMyFreshReels();
  const deleted = useFeedStore((state) => state.deleted);
  const live = usePartnerReelsQuery();
  const loaded = isFeedLive()
    ? (live.data?.mine ?? []).filter((reel) => !deleted[reel.id] && isFresh(reel))
    : [];
  const ids = [...new Set([...shared.map((post) => post.id), ...loaded.map((reel) => reel.id)])];
  const first = shared[0]?.media[0];
  const poster = first?.kind === 'video' ? first.poster : (loaded[0]?.poster ?? null);
  return { ids, poster: ids.length ? poster : null };
}

/** The row's partner cards: each partner's latest reel, watched once all theirs are. */
function usePartnerTiles(): readonly { reel: FeedReel; isSeen: boolean }[] {
  const seen = useFeedStore((state) => state.seenReels);
  const blocked = useFeedStore((state) => state.blocked);
  const muted = useFeedStore((state) => state.muted);
  const live = usePartnerReelsQuery();
  const isShown = (reel: FeedReel) =>
    reel.authorId !== ME_ID && isFresh(reel) && !blocked[reel.authorId] && !muted[reel.authorId];
  if (isFeedLive()) {
    const tiles = (live.data?.groups ?? []).flatMap((group) => {
      const reels = group.reels.filter(isShown);
      const latest = reels.at(-1);
      return latest ? [{ reel: latest, isSeen: reels.every((reel) => !!seen[reel.id]) }] : [];
    });
    return [...tiles.filter((tile) => !tile.isSeen), ...tiles.filter((tile) => tile.isSeen)];
  }
  // Reels leave this row 24 hours after they were posted; yours show in the first card.
  const reels = FEED_REELS.filter(isShown);
  const unseen = reels.filter((reel) => !seen[reel.id]);
  return [...unseen, ...reels.filter((reel) => seen[reel.id])].map((reel) => ({
    reel,
    isSeen: !!seen[reel.id],
  }));
}

/**
 * "Your reel": opens New reel. Once you have shared a reel in the last 24 hours it shows
 * that reel instead, like your partners' cards; tapping it plays your reels and the small +
 * makes another.
 */
function YourReelTile({ isBlocked, onBlocked }: YourReelTileProps) {
  const t = useTranslations('Feed.Home.reels');
  const open = useFeedUi((state) => state.open);
  const me = feedPerson(ME_ID);
  const mine = useYourReels();
  const create = () => (isBlocked ? onBlocked() : open({ kind: 'composer', mode: 'reel' }));
  const plus = <ShellIcon name="plus" size={12} />;

  if (mine.poster !== null) {
    return (
      <li className="relative shrink-0 snap-start">
        <button
          type="button"
          aria-label={t('watchYours')}
          aria-haspopup="dialog"
          onClick={() => open({ kind: 'viewer', postId: mine.ids[0] ?? '', sequence: mine.ids })}
          className={cn(TILE, 'group block cursor-pointer')}
        >
          <ReelPoster
            src={mine.poster}
            alt=""
            sizes="96px"
            className="object-cover transition-transform duration-200 ease-out group-hover:scale-[1.04]"
          />
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-[70px] bg-linear-to-b from-black/0 to-black/65"
          />
          <span
            aria-hidden
            className="absolute inset-0 rounded-[14px] border-3 border-action-primary"
          />
          <span
            aria-hidden
            className="absolute top-[5px] left-[5px] grid size-[38px] place-items-center rounded-full border-2 border-[#3b82f6]"
          >
            <FeedAvatar person={me} size={32} />
          </span>
          <span
            aria-hidden
            className="absolute inset-x-2 bottom-[11px] truncate text-left text-caption text-white"
          >
            {t('yourReel')}
          </span>
        </button>
        <button
          type="button"
          aria-label={t('addAnother')}
          aria-haspopup="dialog"
          aria-disabled={isBlocked || undefined}
          onClick={create}
          className={cn(
            'absolute top-[30px] left-[30px] grid size-[22px] cursor-pointer place-items-center rounded-full border-2 border-white bg-action-primary text-white focus-visible:shadow-focus focus-visible:outline-none',
            isBlocked && 'opacity-40',
          )}
        >
          {plus}
        </button>
      </li>
    );
  }

  return (
    <li className="shrink-0 snap-start">
      <button
        type="button"
        aria-label={t('yourReelLabel')}
        aria-haspopup="dialog"
        aria-disabled={isBlocked || undefined}
        onClick={create}
        className={cn(TILE, 'block cursor-pointer border border-line bg-subtle hover:bg-line/40')}
      >
        <span className="absolute top-[35px] left-1/2 size-[38px] -translate-x-1/2">
          <FeedAvatar person={me} size={32} className="absolute top-[3px] left-[3px]" />
          <span
            aria-hidden
            className={cn(
              'absolute top-[22px] left-[22px] grid size-[18px] place-items-center rounded-full border-2 border-white bg-action-primary text-white',
              isBlocked && 'opacity-40',
            )}
          >
            {plus}
          </span>
        </span>
        <span className="absolute inset-x-2 top-[125px] truncate text-center text-caption text-fg">
          {t('yourReel')}
        </span>
      </button>
    </li>
  );
}

/** A partner's latest reel: a blue outline while it's new, a light tint once watched. */
function PartnerTile({ reel, isSeen }: { reel: FeedReel; isSeen: boolean }) {
  const t = useTranslations('Feed.Home.reels');
  const author = feedPerson(reel.authorId);
  const isNew = !isSeen;
  return (
    <li className="shrink-0 snap-start">
      <Link
        href={partnerReelsHref(author.id)}
        aria-label={
          isNew ? t('watchNew', { name: author.name }) : t('watch', { name: author.name })
        }
        className={cn(TILE, 'group block')}
      >
        <ReelPoster
          src={reel.poster}
          alt=""
          sizes="96px"
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[70px] bg-linear-to-b from-black/0 to-black/65"
        />
        {isSeen ? <span aria-hidden className="absolute inset-0 bg-white/35" /> : null}
        <span
          aria-hidden
          className={cn(
            'absolute top-[5px] left-[5px] grid size-[38px] place-items-center rounded-full border-2',
            isNew ? 'border-[#3b82f6]' : 'top-2 left-2 border-[#cbd5e1]',
          )}
        >
          <FeedAvatar person={author} size={32} />
        </span>
        {/* The blue outline sits over the photo, inside the card's rounded edge. */}
        {isNew ? (
          <span
            aria-hidden
            className="absolute inset-0 rounded-[14px] border-3 border-action-primary"
          />
        ) : null}
        <span
          aria-hidden
          className="absolute inset-x-2 bottom-[11px] truncate text-left text-caption text-white"
        >
          {author.name}
        </span>
      </Link>
    </li>
  );
}

type PartnerReelsProps = {
  isPostingBlocked: boolean;
  onPostingBlocked: () => void;
  className?: string;
};

/**
 * Partner reels (design "Feed / Partner reels"): Your reel, then each partner's latest reel,
 * new ones first with a blue outline. The row scrolls sideways and snaps to each card; every
 * card is a real link or button, so Tab walks along it. The title and the line under it head
 * the row on every screen.
 */
export function PartnerReels({ isPostingBlocked, onPostingBlocked, className }: PartnerReelsProps) {
  const t = useTranslations('Feed.Home.reels');
  const tiles = usePartnerTiles();

  return (
    <section
      aria-labelledby="partner-reels-title"
      className={cn(
        'flex flex-col gap-2.5 border-b border-line bg-surface py-[13px] md:gap-3 md:rounded-2xl md:border md:p-4',
        className,
      )}
    >
      <div className="flex items-center gap-3 px-4 md:px-0">
        <h2
          id="partner-reels-title"
          className="flex-1 text-caption text-fg-secondary md:text-body-md md:font-medium md:text-fg"
        >
          {t('title')}
        </h2>
      </div>
      <p className="px-4 text-caption text-fg-secondary md:px-0">{t('description')}</p>
      <ul
        aria-label={t('listLabel')}
        className="scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto overscroll-x-contain px-4 md:scroll-px-0 md:gap-3.5 md:px-0"
      >
        <YourReelTile isBlocked={isPostingBlocked} onBlocked={onPostingBlocked} />
        {tiles.map(({ reel, isSeen }) => (
          <PartnerTile key={reel.id} reel={reel} isSeen={isSeen} />
        ))}
      </ul>
    </section>
  );
}
