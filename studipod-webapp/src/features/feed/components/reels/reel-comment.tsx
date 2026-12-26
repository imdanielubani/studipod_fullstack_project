'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { feedPerson, ME_ID } from '../../lib/feed-people';
import type { FeedComment } from '../../lib/types';
import { COMMENT_HIGHLIGHT_TRANSITION, useCommentFocus } from '../comment-focus';
import { FeedAvatar } from '../feed-avatar';
import { useSafetyToasts } from '../safety/use-safety-toasts';
import { CommentMenu, type CommentMenuItem } from './reel-comment-menu';
import { commentLikeKey, parseAgo } from './reel-data';

/** "2 hours ago", "45 mins ago", "Just now" from a comment's short time label. */
export function useAgoLabel(): (ago: string) => string {
  const t = useTranslations('Feed.ReelComments');
  return (ago) => {
    const parts = parseAgo(ago);
    switch (parts.unit) {
      case 'now':
        return t('justNow');
      case 'minutes':
        return t('minutesAgo', { count: parts.count });
      case 'hours':
        return t('hoursAgo', { count: parts.count });
      case 'days':
        return t('daysAgo', { count: parts.count });
      case 'weeks':
        return t('weeksAgo', { count: parts.count });
      default:
        return parts.text;
    }
  };
}

type ReelCommentProps = {
  reelId: string;
  comment: FeedComment;
  /** The comment at the top of this thread (replies go under it). */
  parentId?: string;
  /** Highlighted while you write a reply to it. */
  isReplyTarget?: boolean;
  /** Opened from a notification (`?comment=`): scrolled into view and highlighted briefly. */
  isFocused?: boolean;
  onReply?: () => void;
};

/**
 * One comment (design "Reel/Comments", Comment): avatar, name and time, the text, then Reply,
 * the like count and ⋯; a heart on the right likes it (it springs like a post's). Replies sit
 * under their comment, indented, without Reply of their own.
 */
export function ReelComment({
  reelId,
  comment,
  parentId,
  isReplyTarget,
  isFocused = false,
  onReply,
}: ReelCommentProps) {
  const t = useTranslations('Feed.ReelComments');
  const agoLabel = useAgoLabel();
  const author = feedPerson(comment.authorId);
  const likeKey = commentLikeKey(reelId, comment.id);
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const deleteComment = useFeedStore((state) => state.deleteComment);
  const open = useFeedUi((state) => state.open);
  const { isLiked, count } = likeState(
    likes,
    likeKey,
    comment.likeCount,
    comment.isLikedByYou ?? false,
  );
  const [presses, setPresses] = useState(0);
  const isYours = comment.authorId === ME_ID;
  const toasts = useSafetyToasts();
  const { ref: focusRef, isHighlighted } = useCommentFocus<HTMLLIElement>(isFocused);

  const onCopy = () => void toasts.copyComment(comment.text);
  const onDelete = () => {
    deleteComment(comment.id);
    toasts.commentDeleted('reel');
  };
  const onReport = () =>
    open({ kind: 'report', target: { type: 'comment', id: comment.id, parentId: reelId } });

  // Yours to delete; on your own reel you can delete others' comments too (the API says so).
  const menuItems: readonly CommentMenuItem[] = isYours
    ? [{ label: t('delete'), isDanger: true, onSelect: onDelete }]
    : [
        { label: t('copyText'), onSelect: onCopy },
        ...(comment.canDelete ? [{ label: t('delete'), isDanger: true, onSelect: onDelete }] : []),
        { label: t('report'), isDanger: true, onSelect: onReport },
      ];

  return (
    <li
      ref={focusRef}
      className={cn(
        'flex animate-enter gap-3 rounded-lg py-2',
        COMMENT_HIGHLIGHT_TRANSITION,
        parentId ? 'pl-[44px]' : '',
        // Highlighted while you reply to it, or briefly when a notification opened it.
        (isReplyTarget || isHighlighted) &&
          (parentId ? '-mx-2 bg-info-subtle pr-2 pl-[52px]' : '-mx-2 bg-info-subtle px-2'),
      )}
    >
      <PrefetchLink
        href={profileHref(author.id)}
        aria-label={author.name}
        tabIndex={-1}
        className="shrink-0 rounded-full"
      >
        <FeedAvatar person={author} size={32} />
      </PrefetchLink>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-body-sm">
          <PrefetchLink
            href={profileHref(author.id)}
            className="rounded-sm font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {author.name}
          </PrefetchLink>
          <span className="text-caption text-fg-tertiary">{agoLabel(comment.ago)}</span>
        </p>
        <p className="text-body-sm break-words whitespace-pre-line text-fg">{comment.text}</p>
        <div className="flex items-center gap-4 pt-0.5 text-caption text-fg-secondary">
          {onReply ? (
            <button
              type="button"
              onClick={onReply}
              className="cursor-pointer rounded-sm font-medium hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('reply')}
            </button>
          ) : null}
          {count > 0 ? <span className="tabular-nums">{t('likes', { count })}</span> : null}
          <CommentMenu label={t('more', { name: author.name })} items={menuItems} />
        </div>
      </div>
      <button
        type="button"
        aria-pressed={isLiked}
        aria-label={isLiked ? t('unlike', { name: author.name }) : t('like', { name: author.name })}
        onClick={() => {
          setPresses((value) => value + 1);
          toggleLike(likeKey, isLiked);
        }}
        className="grid size-8 shrink-0 cursor-pointer place-items-center self-start rounded-full transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
      >
        <span
          key={presses}
          className={cn('inline-flex', presses > 0 && isLiked && 'animate-like-pop')}
        >
          <ShellIcon
            name={isLiked ? 'heart-filled' : 'heart'}
            size={18}
            className={isLiked ? 'text-[#e11d48]' : 'text-icon-strong'}
          />
        </span>
      </button>
    </li>
  );
}
