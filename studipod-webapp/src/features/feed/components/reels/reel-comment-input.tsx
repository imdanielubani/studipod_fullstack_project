'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { notify } from '@/components/ui/toast';
import { FOCUS_WITHOUT_SCROLL } from '@/hooks/use-visual-viewport';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { getFeedApi, isFeedLive } from '../../api';
import { peopleInComments, toComment } from '../../api/adapt';
import { feedKeys } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedReel } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';
import { insertAtCursor, QuickEmojiRow } from '../quick-emoji-row';
import { ON_DARK_FOCUS } from './reel-controls';
import { replyKey } from './reel-data';
import type { FeedComment } from '../../lib/types';

/** Who a reply goes to: always a comment at the top of a thread. */
export type ReplyTarget = { commentId: string; name: string };

type ReelCommentInputProps = {
  reel: FeedReel;
  replyTarget: ReplyTarget | null;
  /** After a comment or reply is posted (clears the reply). */
  onPosted: () => void;
  /** The bar under the reel on phones and tablets, over the dark screen. */
  isOnDark?: boolean;
  /** The row of quick emoji over the field (the comments sheet on phones and tablets). */
  hasQuickEmoji?: boolean;
  className?: string;
};

const MAX_COMMENT_LENGTH = 2000;

/** Marks the field so Reply can focus whichever one is on screen. */
export const COMMENT_INPUT_ATTRIBUTE = 'data-reel-comment-input';

/** Focuses the visible comment field (the panel's on desktop, the bar's below that). */
export function focusVisibleCommentInput(): void {
  const fields = document.querySelectorAll<HTMLInputElement>(`[${COMMENT_INPUT_ATTRIBUTE}]`);
  const visible = [...fields].find((field) => field.getClientRects().length > 0);
  visible?.focus();
}

/**
 * "Add a comment for Priya Shah … Post" (design "Reel/Comments", footer): your avatar, a
 * rounded field and Post, which turns active once there is something to send. Replying, it
 * says "Reply to Sarah Kelly" and the reply goes under her comment.
 */
export function ReelCommentInput({
  reel,
  replyTarget,
  onPosted,
  isOnDark,
  hasQuickEmoji,
  className,
}: ReelCommentInputProps) {
  const t = useTranslations('Feed.ReelComments');
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const addComment = useFeedStore((state) => state.addComment);
  const queryClient = useQueryClient();
  const [isSending, setIsSending] = useState(false);
  const author = feedPerson(reel.authorId);
  const canPost = text.trim().length > 0 && !isSending;
  const placeholder = replyTarget
    ? t('replyTo', { name: replyTarget.name })
    : t('addCommentFor', { name: author.name });

  /** With the API: sent, then shown in place straight away while the list reloads. */
  const sendLive = async (body: string) => {
    setIsSending(true);
    try {
      const view = await getFeedApi().addComment(reel.id, body, replyTarget?.commentId);
      const cache = useFeedCache.getState();
      cache.remember({ people: peopleInComments([view]) });
      cache.setComments(
        reel.id,
        withComment(cache.comments[reel.id] ?? [], toComment(view), replyTarget?.commentId),
      );
      setText('');
      onPosted();
      void queryClient.invalidateQueries({ queryKey: feedKeys.comments(reel.id) });
    } catch (error: unknown) {
      const message =
        isApiError(error) && error.status > 0 && error.status < 500
          ? error.message
          : t('postFailed');
      notify.error({ title: message, phoneText: message, dismissLabel: t('dismiss') });
    } finally {
      setIsSending(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canPost) return;
    if (isFeedLive()) {
      void sendLive(text.trim());
      return;
    }
    const targetId = replyTarget ? replyKey(reel.id, replyTarget.commentId) : reel.id;
    addComment(targetId, {
      id: `${targetId}-mine-${Date.now()}`,
      authorId: ME_ID,
      text: text.trim(),
      ago: 'now',
      likeCount: 0,
    });
    setText('');
    onPosted();
  };

  const addEmoji = (emoji: string) => {
    const field = inputRef.current;
    const next = insertAtCursor(text, emoji, field);
    if (next.text.length > MAX_COMMENT_LENGTH) return;
    setText(next.text);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  const form = (
    <form
      onSubmit={onSubmit}
      className={cn('flex items-center gap-3', !hasQuickEmoji && className)}
    >
      <FeedAvatar person={feedPerson(ME_ID)} size={28} />
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <input
        ref={inputRef}
        id={id}
        {...{ [COMMENT_INPUT_ATTRIBUTE]: '' }}
        // Tapping it never scrolls the reel behind out of place.
        {...FOCUS_WITHOUT_SCROLL}
        value={text}
        maxLength={MAX_COMMENT_LENGTH}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className={cn(
          'h-[38px] min-w-0 flex-1 rounded-full px-4 text-body-sm transition-shadow duration-150 ease-out focus:outline-none',
          isOnDark
            ? 'bg-white/10 text-white placeholder:text-white/60 focus-visible:ring-2 focus-visible:ring-white/70'
            : 'bg-subtle text-fg placeholder:text-fg-secondary focus-visible:shadow-focus',
        )}
      />
      <button
        type="submit"
        disabled={!canPost}
        className={cn(
          'rounded-sm text-body-sm font-medium transition-[color,opacity] duration-150 ease-out',
          isOnDark
            ? cn('text-white', ON_DARK_FOCUS)
            : 'text-link focus-visible:shadow-focus focus-visible:outline-none',
          canPost ? 'cursor-pointer hover:underline' : 'opacity-60',
        )}
      >
        {t('post')}
      </button>
    </form>
  );

  if (reel.areCommentsOff) {
    return (
      <p
        className={cn('text-body-sm', isOnDark ? 'text-white/75' : 'text-fg-secondary', className)}
      >
        {t('off')}
      </p>
    );
  }
  if (!hasQuickEmoji) return form;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {/* Desktop's side panel has room for the keyboard's own emoji; no quick row there. */}
      <QuickEmojiRow onPick={addEmoji} className="lg:hidden" />
      {form}
    </div>
  );
}

/** The list with a new comment added: at the end, or under the comment it answers. */
export function withComment(
  list: readonly FeedComment[],
  comment: FeedComment,
  parentId: string | undefined,
): readonly FeedComment[] {
  if (!parentId) return [...list, comment];
  return list.map((entry) =>
    entry.id === parentId ? { ...entry, replies: [...(entry.replies ?? []), comment] } : entry,
  );
}
