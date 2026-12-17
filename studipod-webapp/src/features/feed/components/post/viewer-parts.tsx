'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { FollowLink } from './post-card';
import { ActionButton, LikeButton } from './post-actions';
import { closeOverlay } from './overlay-return';

/** Captions longer than this fold to two lines on phones, with "more". */
const LONG_CAPTION = 90;

const RAIL_BUTTON = 'h-auto w-14 rounded-xl text-white';

type AuthorBlockProps = {
  post: FeedPost;
  /** From a profile the line shows their profession, not their exam. */
  isFromProfile?: boolean;
  /** Folds long captions to two lines (phones and tablets). */
  canFold?: boolean;
  onNavigate: () => void;
  /** Buttons at the right of the name row (Save and ⋯ on phones). */
  trailing?: ReactNode;
  className?: string;
};

/** "Chidi Okafor / Final FRCA · 2 hours ago" and the caption, over the dark viewer. */
export function AuthorBlock({
  post,
  isFromProfile,
  canFold,
  onNavigate,
  trailing,
  className,
}: AuthorBlockProps) {
  const t = useTranslations('Feed.Viewer');
  const [isExpanded, setIsExpanded] = useState(false);
  const author = feedPerson(post.authorId);
  const href = profileHref(author.id);
  const isFolded = !!canFold && !isExpanded && post.caption.length > LONG_CAPTION;
  const meta = isFromProfile
    ? t('metaProfession', { profession: author.profession, ago: post.ago })
    : t('metaExam', { exam: author.exam, ago: post.ago });

  return (
    <div className={cn('flex flex-col gap-3 text-white', className)}>
      <div className="flex items-center gap-3">
        <Link
          href={href}
          onClick={onNavigate}
          aria-label={t('openProfile', { name: author.name })}
          className="shrink-0 rounded-full focus-visible:shadow-focus focus-visible:outline-none"
        >
          <FeedAvatar person={author} size={40} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={href}
              onClick={onNavigate}
              className="truncate rounded-sm text-body-md font-medium hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {author.name}
            </Link>
            <FollowLink person={author} className="text-[#93c5fd]" />
          </div>
          <p className="text-caption text-white/70">{meta}</p>
        </div>
        {trailing}
      </div>
      {post.caption ? (
        <p
          className={cn(
            'text-body-sm whitespace-pre-line text-white/90',
            isFolded && 'line-clamp-2',
          )}
        >
          {post.caption}
        </p>
      ) : null}
      {canFold && post.caption.length > LONG_CAPTION ? (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="-mt-2 w-fit cursor-pointer rounded-sm text-body-sm font-medium text-white/70 hover:text-white focus-visible:shadow-focus focus-visible:outline-none"
        >
          {isExpanded ? t('readLess') : t('readMore')}
        </button>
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
  /** Phones show Save and ⋯ beside the name instead. */
  isCompact?: boolean;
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
      isStacked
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
        'grid size-12 cursor-pointer place-items-center rounded-full bg-white/10 text-white transition-colors duration-150 ease-out hover:bg-white/20 focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      <ShellIcon name="more" size={22} />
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
  isCompact,
  className,
}: RailProps) {
  const t = useTranslations('Feed.Viewer');
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const { isLiked, count } = likeState(likes, post.id, post.likeCount, post.isLikedByYou);

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <LikeButton
        isLiked={isLiked}
        count={count}
        isOnMedia
        isStacked
        onToggle={() => toggleLike(post.id, isLiked)}
        className={RAIL_BUTTON}
      />
      <ActionButton
        icon="comment"
        count={commentCount}
        label={t('comments', { count: commentCount })}
        isOnMedia
        isStacked
        onClick={onComments}
        className={RAIL_BUTTON}
      />
      <ActionButton
        icon="send"
        count={post.shareCount}
        label={t('send', { count: post.shareCount })}
        isOnMedia
        isStacked
        onClick={onSend}
        className={RAIL_BUTTON}
      />
      {isCompact ? null : (
        <>
          <SaveButton postId={post.id} />
          <MoreButton onMore={onMore} />
        </>
      )}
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
        'z-10 grid size-10 cursor-pointer place-items-center rounded-full text-white transition-colors duration-150 ease-out hover:bg-white/10 focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      <ShellIcon name="x" size={22} />
    </button>
  );
}
