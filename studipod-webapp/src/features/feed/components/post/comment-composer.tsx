'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { FOCUS_WITHOUT_SCROLL } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { feedPerson, ME_ID } from '../../lib/feed-people';
import { FeedAvatar } from '../feed-avatar';
import { insertAtCursor, QuickEmojiRow } from '../quick-emoji-row';
import { sendComment } from './live-comments';
import { repliesKey } from './post-lookup';

export type ReplyTarget = { commentId: string; name: string };

type CommentComposerProps = {
  /** The post the comment goes on. */
  postId: string;
  /** "Add a comment for Chidi Okafor"; without it, "Add a comment" (from a profile). */
  authorName?: string;
  replyTo?: ReplyTarget | null;
  onCancelReply?: () => void;
  /** After posting: the new comment's id and, for a reply, the comment it answers. */
  onPosted?: (commentId: string, parentCommentId: string | null) => void;
  /** Dark field on the viewer's photo (tablet and phone); light everywhere else. */
  isOnDark?: boolean;
  /** The row of quick emoji over the field (the comments sheet on phones and tablets). */
  hasQuickEmoji?: boolean;
  className?: string;
};

const MAX_LENGTH = 2000;

/**
 * "Add a comment for Chidi Okafor … Post" (design post viewer): your avatar, a rounded
 * field and Post, which turns blue once there is something to send. Replying shows
 * "Replying to Sarah Kelly" with a way to cancel, and the reply goes under that comment.
 */
export function CommentComposer({
  postId,
  authorName,
  replyTo,
  onCancelReply,
  onPosted,
  isOnDark,
  hasQuickEmoji,
  className,
}: CommentComposerProps) {
  const t = useTranslations('Feed.Comments');
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const addComment = useFeedStore((state) => state.addComment);
  const canPost = text.trim().length > 0;

  // Choosing Reply puts the cursor in the field, ready to type.
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canPost) return;
    const commentId = `${postId}-mine-${Date.now()}`;
    const target = replyTo ? repliesKey(postId, replyTo.commentId) : postId;
    const pending = { id: commentId, authorId: ME_ID, text: text.trim(), ago: 'now', likeCount: 0 };
    addComment(target, pending);
    sendComment(postId, target, pending, replyTo?.commentId ?? null);
    setText('');
    onPosted?.(commentId, replyTo?.commentId ?? null);
    onCancelReply?.();
  };

  const addEmoji = (emoji: string) => {
    const field = inputRef.current;
    const next = insertAtCursor(text, emoji, field);
    if (next.text.length > MAX_LENGTH) return;
    setText(next.text);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  const placeholder = replyTo
    ? t('replyPlaceholder', { name: replyTo.name })
    : authorName
      ? t('placeholder', { name: authorName })
      : t('placeholderShort');

  return (
    <form onSubmit={onSubmit} className={cn('flex flex-col gap-2 px-4 py-3', className)}>
      {replyTo ? (
        <p
          className={cn(
            'flex animate-fade-in items-center gap-2 text-caption',
            isOnDark ? 'text-white/75' : 'text-fg-secondary',
          )}
        >
          {t('replyingTo', { name: replyTo.name })}
          <button
            type="button"
            onClick={onCancelReply}
            aria-label={t('cancelReply')}
            className="grid size-6 cursor-pointer place-items-center rounded-full hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={14} />
          </button>
        </p>
      ) : null}
      {hasQuickEmoji ? <QuickEmojiRow onPick={addEmoji} /> : null}
      <div className="flex items-center gap-2.5">
        <FeedAvatar person={feedPerson(ME_ID)} size={28} />
        <label htmlFor={id} className="sr-only">
          {t('label')}
        </label>
        <input
          ref={inputRef}
          id={id}
          value={text}
          maxLength={MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="send"
          onChange={(event) => setText(event.target.value)}
          // Under a viewer's post: tapping it never scrolls the post behind out of place.
          {...(isOnDark ? FOCUS_WITHOUT_SCROLL : {})}
          placeholder={placeholder}
          className={cn(
            'h-10 min-w-0 flex-1 rounded-full px-4 text-body-sm transition-[box-shadow] duration-150 ease-out focus:shadow-focus focus:outline-none',
            isOnDark
              ? 'bg-white/10 text-white placeholder:text-white/60'
              : 'bg-subtle text-fg placeholder:text-fg-tertiary',
          )}
        />
        <button
          type="submit"
          disabled={!canPost}
          className={cn(
            'rounded-sm px-1 text-body-md font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
            canPost ? 'cursor-pointer text-link hover:underline' : 'text-[#93c5fd]',
            isOnDark && canPost && 'text-[#93c5fd]',
            isOnDark && !canPost && 'text-white/40',
          )}
        >
          {t('post')}
        </button>
      </div>
    </form>
  );
}
