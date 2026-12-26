'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useFloatAboveKeyboard, type VisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { feedPerson } from '../../lib/feed-people';
import type { FeedReel } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { useSheetDrag } from '../use-sheet-drag';
import { ReelComment } from './reel-comment';
import { ReelCommentInput, type ReplyTarget } from './reel-comment-input';
import type { ReelCommentsLoad, ReelThread } from './reel-hooks';

type ReelCommentsPanelProps = {
  reel: FeedReel;
  threads: readonly ReelThread[];
  total: number;
  /** With the API: the full list loading, or failed to load. */
  load?: ReelCommentsLoad;
  replyTarget: ReplyTarget | null;
  onReply: (target: ReplyTarget) => void;
  onCancelReply: () => void;
  onClose: () => void;
  /** Playing the closing animation before it leaves. */
  isClosing: boolean;
  /**
   * What the open keyboard leaves visible, in layouts where the reel stays behind the
   * keyboard: the panel floats there so its field sits on top of the keyboard.
   */
  floatArea?: VisibleArea | null;
  /** A comment a notification opened (`?comment=`): scrolled to and highlighted if it's here. */
  focusCommentId?: string | null;
};

/**
 * Comments for a reel (design "Reel/Comments" Desktop, Tablet and Mobile). Desktop: a white
 * 460px panel beside the reel that fades and slides in 16px (200ms). Tablet and phone: a
 * sheet across the lower part of the screen that slides up on the drawer curve (280ms), with
 * the reel shrunk above it, quick emoji and the comment field at its bottom; drag it down
 * by its top to close it. Upright, the keyboard pushes the whole sheet up; in landscape the
 * reel stays behind the keyboard and the comments sit on top of it. Lists comments with replies, likes and a ⋯ menu, or "No
 * comments yet".
 */
export function ReelCommentsPanel({
  reel,
  threads,
  total,
  load,
  replyTarget,
  onReply,
  onCancelReply,
  onClose,
  isClosing,
  floatArea = null,
  focusCommentId = null,
}: ReelCommentsPanelProps) {
  const t = useTranslations('Feed.ReelComments');
  const titleId = useId();
  const isSheet = !useMediaQuery('(min-width: 1024px)');
  const { handleProps: dragHandle, sheetStyle } = useSheetDrag(onClose, isSheet && !isClosing);
  const {
    isFloating,
    spacerRef,
    style: floatStyle,
  } = useFloatAboveKeyboard(floatArea, isSheet ? 0 : 12);
  const panelClassName = cn(
    'relative z-30 flex h-[62%] max-h-[640px] min-h-[min(300px,100%)] shrink-0 flex-col overflow-hidden rounded-t-3xl bg-surface text-fg shadow-elevation-xl md:h-[58%]',
    'lg:static lg:z-auto lg:mb-[62px] lg:h-auto lg:max-h-none lg:w-[460px] lg:min-w-[320px] lg:shrink lg:rounded-2xl',
  );
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      {isFloating ? (
        // Keeps the panel's place while it floats above the keyboard.
        <div ref={spacerRef} aria-hidden className={cn(panelClassName, 'invisible')} />
      ) : null}
      <section
        {...VIEWER_CONTENT}
        aria-labelledby={titleId}
        style={{ ...sheetStyle, ...floatStyle }}
        className={cn(
          panelClassName,
          isClosing
            ? 'animate-out duration-150 ease-in fill-mode-forwards slide-out-to-bottom lg:duration-150 lg:slide-out-to-bottom-0 lg:slide-out-to-right-4'
            : 'animate-in ease-out animation-duration-200 slide-in-from-bottom lg:ease-out lg:animation-duration-200 lg:slide-in-from-bottom-0 lg:slide-in-from-right-4',
        )}
      >
        <div {...dragHandle} className="flex shrink-0 cursor-grab justify-center pt-2 lg:hidden">
          <span aria-hidden className="h-1 w-10 rounded-[2px] bg-line-strong" />
        </div>
        <header
          {...dragHandle}
          className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3 lg:px-5 lg:py-3.5"
        >
          <h2
            id={titleId}
            ref={headingRef}
            tabIndex={-1}
            className="text-body-md font-medium text-fg focus:outline-none"
          >
            {t('title')}
          </h2>
          <span className="text-body-sm text-fg-secondary tabular-nums">{total}</span>
          <button
            type="button"
            aria-label={t('close')}
            onClick={onClose}
            className="ml-auto grid size-8 cursor-pointer place-items-center rounded-full text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 lg:px-5">
          {load?.isLoading ? (
            <div role="status" className="flex h-full min-h-[220px] items-center justify-center">
              <span className="sr-only">{t('loading')}</span>
              <span
                aria-hidden
                className="size-7 animate-spin rounded-full border-[3px] border-info-subtle border-t-action-primary motion-reduce:animate-none"
              />
            </div>
          ) : load?.isError ? (
            <div
              role="alert"
              className="flex h-full min-h-[220px] animate-enter flex-col items-center justify-center gap-3 px-6 text-center"
            >
              <p className="text-body-md font-medium text-fg">{t('loadError')}</p>
              <button
                type="button"
                onClick={load.retry}
                className="cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('tryAgain')}
              </button>
            </div>
          ) : threads.length === 0 ? (
            <div className="flex h-full min-h-[220px] animate-fade-in flex-col items-center justify-center gap-2 px-6 text-center">
              <span className="mb-2 grid size-16 place-items-center rounded-full border-2 border-fg text-fg">
                <ShellIcon name="comment" size={28} />
              </span>
              <p className="text-body-lg font-medium text-fg">{t('emptyTitle')}</p>
              <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
            </div>
          ) : (
            <ul className="flex flex-col">
              {threads.map((thread) => (
                <ThreadItems
                  key={thread.comment.id}
                  reelId={reel.id}
                  thread={thread}
                  replyTarget={replyTarget}
                  onReply={onReply}
                  focusCommentId={focusCommentId}
                />
              ))}
            </ul>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-2 border-t border-line px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] lg:px-5 lg:py-3.5">
          {replyTarget ? (
            <p className="flex animate-fade-in items-center gap-1 text-caption">
              <span className="text-fg-secondary">{t('replyingTo')}</span>
              <span className="font-medium text-fg">{replyTarget.name}</span>
              <button
                type="button"
                aria-label={t('cancelReplyLabel', { name: replyTarget.name })}
                onClick={onCancelReply}
                className="ml-auto cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('cancelReply')}
              </button>
            </p>
          ) : null}
          <ReelCommentInput
            key={reel.id}
            reel={reel}
            replyTarget={replyTarget}
            onPosted={onCancelReply}
            hasQuickEmoji
          />
        </footer>
      </section>
    </>
  );
}

function ThreadItems({
  reelId,
  thread,
  replyTarget,
  onReply,
  focusCommentId,
}: {
  reelId: string;
  thread: ReelThread;
  replyTarget: ReplyTarget | null;
  onReply: (target: ReplyTarget) => void;
  focusCommentId: string | null;
}) {
  const { comment, replies } = thread;
  return (
    <>
      <ReelComment
        reelId={reelId}
        comment={comment}
        isReplyTarget={replyTarget?.commentId === comment.id}
        isFocused={comment.id === focusCommentId}
        onReply={() => onReply({ commentId: comment.id, name: feedPerson(comment.authorId).name })}
      />
      {replies.map((reply) => (
        <ReelComment
          key={reply.id}
          reelId={reelId}
          comment={reply}
          parentId={comment.id}
          isFocused={reply.id === focusCommentId}
        />
      ))}
    </>
  );
}
