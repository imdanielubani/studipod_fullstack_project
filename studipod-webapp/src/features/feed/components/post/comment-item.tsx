'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedComment } from '../../lib/types';
import { useSafetyToasts } from '../safety/use-safety-toasts';
import { COMMENT_HIGHLIGHT_TRANSITION, useCommentFocus } from '../comment-focus';
import { FeedAvatar } from '../feed-avatar';
import { useAgoLabel } from '../reels/reel-comment';
import { ActionMenu, type MenuItem } from './action-menu';
import { countDeleted } from './live-comments';
import { commentKey, repliesKey } from './post-lookup';

const SMALL_BUTTON =
  'cursor-pointer rounded-sm text-caption font-medium text-fg-secondary hover:text-fg focus-visible:shadow-focus focus-visible:outline-none';

type CommentItemProps = {
  comment: FeedComment;
  postId: string;
  isReply?: boolean;
  /** Reply always answers the top comment, so threads stay one level deep. */
  onReply: (comment: FeedComment) => void;
  onReport: (comment: FeedComment) => void;
  /** Leaving the screen (a profile link inside the viewer closes it first). */
  onNavigate?: () => void;
  /** Ids of replies you just posted, so their thread opens. */
  openThreadIds?: ReadonlySet<string>;
  /**
   * The comment a notification opened (`?comment=`): it scrolls into view and is highlighted,
   * and a reply's thread opens.
   */
  focusId?: string | null;
};

/** A comment's replies: the sample ones and yours, minus deleted, reported or blocked. */
function useReplies(postId: string, comment: FeedComment): FeedComment[] {
  const added = useFeedStore((state) => state.addedComments[repliesKey(postId, comment.id)]);
  const deleted = useFeedStore((state) => state.deletedComments);
  const reported = useFeedStore((state) => state.reported);
  const blocked = useFeedStore((state) => state.blocked);
  const own = comment.replies ?? [];
  const known = new Set(own.map((entry) => entry.id));
  return [...own, ...(added ?? []).filter((entry) => !known.has(entry.id))].filter(
    (entry) =>
      !deleted[entry.id] && !reported[commentKey(postId, entry.id)] && !blocked[entry.authorId],
  );
}

function CommentLike({
  comment,
  postId,
  name,
}: {
  comment: FeedComment;
  postId: string;
  name: string;
}) {
  const t = useTranslations('Feed.Comments');
  const key = commentKey(postId, comment.id);
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const [presses, setPresses] = useState(0);
  const { isLiked } = likeState(likes, key, comment.likeCount, comment.isLikedByYou);
  return (
    <button
      type="button"
      aria-pressed={isLiked}
      aria-label={isLiked ? t('unlike', { name }) : t('like', { name })}
      onClick={() => {
        setPresses((value) => value + 1);
        toggleLike(key, isLiked);
      }}
      className="-mt-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
    >
      <span
        key={presses}
        className={cn('inline-flex', presses > 0 && isLiked && 'animate-like-pop')}
      >
        <ShellIcon
          name={isLiked ? 'heart-filled' : 'heart'}
          size={16}
          className={isLiked ? 'text-[#e11d48]' : 'text-icon'}
        />
      </span>
    </button>
  );
}

/**
 * One comment (design "Feed/Comment"): avatar, name and when, the text, then Reply, how many
 * likes and ⋯, with a heart on the right. ⋯ offers Copy text, then Delete for your own
 * comments or Report for anyone else's. Replies sit indented under it, folded away.
 */
export function CommentItem({
  comment,
  postId,
  isReply,
  onReply,
  onReport,
  onNavigate,
  openThreadIds,
  focusId = null,
}: CommentItemProps) {
  const t = useTranslations('Feed.Comments');
  const agoLabel = useAgoLabel();
  const toasts = useSafetyToasts();
  const author = feedPerson(comment.authorId);
  const likes = useFeedStore((state) => state.likes);
  const deleteComment = useFeedStore((state) => state.deleteComment);
  const replies = useReplies(postId, comment);
  const [isThreadOpen, setIsThreadOpen] = useState(false);
  // A notification about a reply opens its thread until you fold it away.
  const [isFocusFolded, setIsFocusFolded] = useState(false);
  const { ref: focusRef, isHighlighted } = useCommentFocus<HTMLDivElement>(
    focusId !== null && comment.id === focusId,
  );
  const hasFocusedReply = focusId !== null && replies.some((entry) => entry.id === focusId);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { count } = likeState(
    likes,
    commentKey(postId, comment.id),
    comment.likeCount,
    comment.isLikedByYou,
  );
  const isMine = comment.authorId === ME_ID;
  // Yours, or anyone's on your post (the API says so); on the sample only yours.
  const canDelete = isMine || comment.canDelete === true;
  const showThread =
    isThreadOpen ||
    replies.some((entry) => openThreadIds?.has(entry.id)) ||
    (hasFocusedReply && !isFocusFolded);

  const menuItems: MenuItem[] = [
    {
      id: 'copy',
      label: t('copyText'),
      icon: 'file',
      onSelect: () => void toasts.copyComment(comment.text),
    },
    ...(canDelete
      ? [
          {
            id: 'delete',
            label: t('delete'),
            icon: 'trash' as const,
            isDanger: true,
            hasDivider: true,
            onSelect: () => {
              deleteComment(comment.id);
              countDeleted(postId);
              toasts.commentDeleted('post');
            },
          },
        ]
      : []),
    ...(isMine
      ? []
      : [
          {
            id: 'report',
            label: t('report'),
            icon: 'alert' as const,
            isDanger: true,
            hasDivider: !canDelete,
            onSelect: () => onReport(comment),
          },
        ]),
  ];

  return (
    <li className="flex animate-enter flex-col gap-3">
      <div
        ref={focusRef}
        className={cn(
          '-m-1.5 flex items-start gap-3 rounded-lg p-1.5',
          COMMENT_HIGHLIGHT_TRANSITION,
          isHighlighted && 'bg-info-subtle',
        )}
      >
        <PrefetchLink
          href={profileHref(author.id)}
          onClick={onNavigate}
          // The name beside it is the same link for keyboards and screen readers.
          tabIndex={-1}
          aria-hidden
          className="shrink-0 rounded-full"
        >
          <FeedAvatar person={author} size={isReply ? 24 : 32} />
        </PrefetchLink>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <PrefetchLink
              href={profileHref(author.id)}
              onClick={onNavigate}
              className="rounded-sm text-body-sm font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {author.name}
            </PrefetchLink>
            <span className="text-caption text-fg-tertiary">{agoLabel(comment.ago)}</span>
          </p>
          <p className="text-body-sm break-words whitespace-pre-line text-fg">{comment.text}</p>
          <div className="mt-1 flex items-center gap-4">
            <button
              type="button"
              onClick={() => onReply(comment)}
              aria-label={t('replyTo', { name: author.name })}
              className={SMALL_BUTTON}
            >
              {t('reply')}
            </button>
            {count > 0 ? (
              <span className="text-caption text-fg-tertiary">{t('likes', { count })}</span>
            ) : null}
            <button
              type="button"
              aria-haspopup="menu"
              aria-label={t('more', { name: author.name })}
              onClick={(event) => {
                setMenuAnchor(event.currentTarget);
                setIsMenuOpen(true);
              }}
              className="grid h-6 w-7 cursor-pointer place-items-center rounded-sm text-fg-secondary hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
            >
              <ShellIcon name="more" size={16} />
            </button>
          </div>
        </div>
        <CommentLike comment={comment} postId={postId} name={author.name} />
      </div>

      {replies.length > 0 && !isReply ? (
        <div className="flex flex-col gap-3 pl-11">
          <button
            type="button"
            aria-expanded={showThread}
            onClick={() => {
              setIsThreadOpen(!showThread);
              if (showThread) setIsFocusFolded(true);
            }}
            className={cn(SMALL_BUTTON, 'flex w-fit items-center gap-2')}
          >
            <span aria-hidden className="h-px w-6 bg-line-strong" />
            {showThread ? t('hideReplies') : t('viewReplies', { count: replies.length })}
          </button>
          {showThread ? (
            <ul className="flex flex-col gap-3">
              {replies.map((reply) => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  postId={postId}
                  isReply
                  onReply={() => onReply(comment)}
                  onReport={onReport}
                  onNavigate={onNavigate}
                  focusId={focusId}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Mounted once ⋯ is first pressed, so a long thread doesn't hold a menu per comment. */}
      {menuAnchor ? (
        <ActionMenu
          open={isMenuOpen}
          label={t('menu')}
          items={menuItems}
          anchor={menuAnchor}
          onClose={() => setIsMenuOpen(false)}
        />
      ) : null}
    </li>
  );
}
