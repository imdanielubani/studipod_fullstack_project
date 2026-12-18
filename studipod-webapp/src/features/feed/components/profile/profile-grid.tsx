'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import type { FeedPost, FeedReel } from '../../lib/types';

/** Tiles rise in 30ms apart; from the ninth on they all start together (design motion notes). */
const STAGGER_MS = 30;
const STAGGER_LIMIT = 9;

export type GridItem =
  { kind: 'post'; post: FeedPost } | { kind: 'reel'; reel: FeedReel; href: Route };

const TILE = cn(
  'group relative block aspect-square w-full cursor-pointer overflow-hidden bg-subtle',
  'focus-visible:z-10 focus-visible:shadow-focus focus-visible:outline-none',
);

function TileStats({ likes, comments }: { likes: number; comments: number }) {
  return (
    <span
      aria-hidden
      className="absolute inset-0 hidden items-center justify-center gap-6 bg-overlay text-body-md font-medium text-white opacity-0 transition-opacity duration-150 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 md:flex"
    >
      <span className="flex items-center gap-1.5">
        <ShellIcon name="heart-filled" size={20} />
        {likes}
      </span>
      <span className="flex items-center gap-1.5">
        <ShellIcon name="comment" size={20} />
        {comments}
      </span>
    </span>
  );
}

function TileImage({ src, alt }: { src: string; alt: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(min-width: 1280px) 312px, 33vw"
      className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
    />
  );
}

function TileMark({ isVideo, isMultiple }: { isVideo: boolean; isMultiple: boolean }) {
  const t = useTranslations('Feed.PersonProfile.tile');
  if (!isVideo && !isMultiple) return null;
  return (
    <span className="absolute top-2 right-2 text-white drop-shadow md:top-2.5 md:right-2.5">
      <ShellIcon name={isVideo ? 'video' : 'layers'} size={20} />
      <span className="sr-only">{isVideo ? t('video') : t('multiple')}</span>
    </span>
  );
}

/** One square of a profile grid (design "Profile/Tile"): cropped photo, marks, hover numbers. */
function PostTile({ post, sequence }: { post: FeedPost; sequence: readonly string[] }) {
  const t = useTranslations('Feed.PersonProfile.tile');
  const likes = useFeedStore((state) => state.likes);
  const open = useFeedUi((state) => state.open);
  const { count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);
  const first = post.media[0];
  if (!first) return null;
  const src = first.kind === 'photo' ? first.src : first.poster;
  return (
    <button
      type="button"
      aria-label={`${t('open', { caption: post.caption })}. ${t('likes', { count })}, ${t('comments', { count: post.commentCount })}`}
      onClick={() => open({ kind: 'viewer', postId: post.id, fromProfile: true, sequence })}
      className={TILE}
    >
      <TileImage src={src} alt={first.alt} />
      <TileMark isVideo={first.kind === 'video'} isMultiple={post.media.length > 1} />
      <TileStats likes={count} comments={post.commentCount} />
    </button>
  );
}

function ReelTile({ reel, href }: { reel: FeedReel; href: Route }) {
  const t = useTranslations('Feed.PersonProfile.tile');
  return (
    <Link href={href} aria-label={t('open', { caption: reel.caption })} className={TILE}>
      <TileImage src={reel.poster} alt={reel.alt} />
      <TileMark isVideo isMultiple={false} />
      <TileStats likes={reel.likeCount} comments={reel.commentCount} />
    </Link>
  );
}

const keyOf = (item: GridItem) => (item.kind === 'post' ? item.post.id : item.reel.id);

/**
 * A profile's posts as squares, three across, 4px apart (2px on phones). Each tile opens the
 * post viewer over the profile; tiles rise in one after another when the grid appears.
 */
export function PostGrid({ items, label }: { items: readonly GridItem[]; label: string }) {
  // The viewer moves through the grid’s posts in order (reels open in the Reels player).
  const sequence = items.flatMap((item) => (item.kind === 'post' ? [item.post.id] : []));
  return (
    <ul aria-label={label} className="grid grid-cols-3 gap-[3px] md:gap-1">
      {items.map((item, index) => (
        <li
          key={keyOf(item)}
          className="animate-enter"
          style={
            {
              animationDelay: `${Math.min(index, STAGGER_LIMIT - 1) * STAGGER_MS}ms`,
            } satisfies CSSProperties
          }
        >
          {item.kind === 'post' ? (
            <PostTile post={item.post} sequence={sequence} />
          ) : (
            <ReelTile reel={item.reel} href={item.href} />
          )}
        </li>
      ))}
    </ul>
  );
}

export const postItems = (posts: readonly FeedPost[]): readonly GridItem[] =>
  posts.map((post) => ({ kind: 'post', post }));

type EmptyStateProps = {
  icon: 'grid' | 'bookmark' | 'image' | 'layers' | 'users' | 'ban';
  title: string;
  body: string;
  action?: ReactNode;
  /** Collections: a 16/24 title and 13/18 line at every size (design "Collection (empty)"). */
  isCompact?: boolean;
  className?: string;
};

/** Empty tab or list (design "No posts yet", "Nothing saved yet"): a ringed icon, title and line. */
export function ProfileEmpty({
  icon,
  title,
  body,
  action,
  isCompact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex animate-enter flex-col items-center gap-2 px-6 py-14 text-center',
        isCompact ? 'gap-2.5 px-8' : 'md:py-20',
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-full border-[1.5px] border-fg text-fg md:size-16"
      >
        <ShellIcon name={icon} size={26} />
      </span>
      <p className={cn('text-h4 font-semibold text-fg', !isCompact && 'md:text-h3')}>{title}</p>
      <p
        className={cn(
          'max-w-[360px] text-body-sm text-fg-secondary',
          !isCompact && 'md:text-body-md',
        )}
      >
        {body}
      </p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
