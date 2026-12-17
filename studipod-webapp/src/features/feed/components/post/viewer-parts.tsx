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

/** Captions longer than this fold to three lines on phones, with "more". */
const LONG_CAPTION = 140;

const RAIL_BUTTON = 'text-white';

const CAPTION = 'block text-body-sm whitespace-pre-line text-white/90';

type AuthorBlockProps = {
  post: FeedPost;
  /** From a profile the line shows their profession, not their exam. */
  isFromProfile?: boolean;
  /** Folds long captions to three lines (phones). */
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
  const canFoldCaption = !!canFold && post.caption.length > LONG_CAPTION;
  const isFolded = canFoldCaption && !isExpanded;
  const meta = isFromProfile
    ? t('metaProfession', { profession: author.profession, ago: post.ago })
    : t('metaExam', { exam: author.exam, ago: post.ago });

  return (
    <div className={cn('flex flex-col gap-2.5 text-white', className)}>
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
          <p className="text-caption text-white/75">{meta}</p>
        </div>
        {trailing}
      </div>
      {post.caption && canFoldCaption ? (
        // Long captions fold to three lines on phones; tapping the caption opens it.
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="cursor-pointer rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
        >
          <span className={cn(CAPTION, isFolded && 'line-clamp-3')}>{post.caption}</span>
          <span className="sr-only">{isExpanded ? t('readLess') : t('readMore')}</span>
        </button>
      ) : post.caption ? (
        <p className={CAPTION}>{post.caption}</p>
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
    <div className={cn('flex flex-col items-center gap-[18px] lg:gap-5', className)}>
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
