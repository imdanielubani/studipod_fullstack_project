'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ExpandableCaption } from '../expandable-caption';
import { FeedAvatar } from '../feed-avatar';
import { useAgoLabel } from '../posted-time';
import { FollowLink } from './post-card';
import { ActionButton, LikeButton } from './post-actions';
import { closeOverlay } from './overlay-return';
import { isTextPost } from './text-post';

const RAIL_BUTTON = 'text-white';

type AuthorBlockProps = {
  post: FeedPost;
  /** From a profile the line shows their profession, not their exam. */
  isFromProfile?: boolean;
  onNavigate: () => void;
  /** Buttons at the right of the name row (Save and ⋯ on phones). */
  trailing?: ReactNode;
  className?: string;
};

/**
 * "Chidi Okafor / Final FRCA · 2 hours ago" and the caption over the dark viewer. A long
 * caption shows three lines with "See more". A text post's words fill the panel above, so
 * they don't show twice.
 */
export function AuthorBlock({
  post,
  isFromProfile,
  onNavigate,
  trailing,
  className,
}: AuthorBlockProps) {
  const t = useTranslations('Feed.Viewer');
  const author = feedPerson(post.authorId);
  const href = profileHref(author.id);
  const ago = useAgoLabel(post);
  const meta = isFromProfile
    ? t('metaProfession', { profession: author.profession, ago })
    : t('metaExam', { exam: author.exam, ago });

  return (
    <div className={cn('flex flex-col gap-2.5 text-white', className)}>
      <div className="flex items-center gap-3">
        <PrefetchLink
          href={href}
          onClick={onNavigate}
          aria-label={t('openProfile', { name: author.name })}
          className="shrink-0 rounded-full focus-visible:shadow-focus focus-visible:outline-none"
        >
          <FeedAvatar person={author} size={40} />
        </PrefetchLink>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <PrefetchLink
              href={href}
              onClick={onNavigate}
              className="truncate rounded-sm text-body-md font-medium hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {author.name}
            </PrefetchLink>
            <FollowLink person={author} className="text-[#93c5fd]" />
          </div>
          <p className="text-caption text-white/75">{meta}</p>
        </div>
        {trailing}
      </div>
      {post.caption && !isTextPost(post) ? (
        <ExpandableCaption
          text={post.caption}
          isOnDark
          className="text-body-sm"
          textClassName="text-white/90"
        />
      ) : null}
    </div>
  );
}

type RailProps = {
  post: FeedPost;
  commentCount: number;
  onComments: () => void;
  onSend: () => void;
  onMore: (button: HTMLElement) => void;
  className?: string;
};

/** Save as a round viewer button; shared by the rail and the phone's name row. */
export function SaveButton({ postId, className }: { postId: string; className?: string }) {
  const t = useTranslations('Feed.Viewer');
  const isSaved = useFeedStore((state) => !!state.saved[postId]);
  const toggleSave = useFeedStore((state) => state.toggleSave);
  return (
    <ActionButton
      icon="bookmark"
      label={isSaved ? t('unsave') : t('save')}
      isPressed={isSaved}
      isOnMedia
      isCircled
      onClick={() => toggleSave(postId)}
      className={cn(RAIL_BUTTON, isSaved && '[&>span]:text-[#fbbf24]', className)}
    />
  );
}

export function MoreButton({
  onMore,
  className,
}: {
  onMore: (button: HTMLElement) => void;
  className?: string;
}) {
  const t = useTranslations('Feed.Viewer');
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-label={t('more')}
      onClick={(event) => onMore(event.currentTarget)}
      className={cn(
        'grid size-11 cursor-pointer place-items-center rounded-full bg-white/12 text-white transition-colors duration-150 ease-out hover:bg-white/20 focus-visible:shadow-focus focus-visible:outline-none lg:size-12 lg:bg-white/10',
        className,
      )}
    >
      <ShellIcon name="more" size={24} />
    </button>
  );
}

/**
 * The viewer's actions (design post viewer): Like with its count, Comments, Send, Save and
 * ⋯, stacked beside the photo. Like springs and rolls its count like the feed card.
 */
export function ViewerRail({
  post,
  commentCount,
  onComments,
  onSend,
  onMore,
  className,
}: RailProps) {
  const t = useTranslations('Feed.Viewer');
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);

  return (
    <div
      {...VIEWER_CONTENT}
      className={cn('flex flex-col items-center gap-[18px] lg:gap-5', className)}
    >
      <LikeButton
        isLiked={isLiked}
        count={count}
        isOnMedia
        isCircled
        onToggle={() => toggleLike(post.id, isLiked)}
        className={RAIL_BUTTON}
      />
      <ActionButton
        icon="comment"
        count={commentCount}
        label={t('comments', { count: commentCount })}
        isOnMedia
        isCircled
        onClick={onComments}
        className={RAIL_BUTTON}
      />
      <ActionButton
        icon="send"
        count={post.shareCount}
        label={t('send', { count: post.shareCount })}
        isOnMedia
        isCircled
        onClick={onSend}
        className={RAIL_BUTTON}
      />
      <SaveButton postId={post.id} />
      <MoreButton onMore={onMore} />
    </div>
  );
}

/** The viewer's X: closes it (and anything it was opened over). */
export function CloseButton({ label, className }: { label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => closeOverlay({ isFinal: true })}
      aria-label={label}
      className={cn(
        'z-10 grid size-11 cursor-pointer place-items-center rounded-full text-white transition-colors duration-150 ease-out hover:bg-white/10 focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      <ShellIcon name="x" size={24} />
    </button>
  );
}
