'use client';

import { Deferred } from '@/components/ui/deferred';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useFloatAboveKeyboard, type VisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedComment, FeedPost } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { useSheetDrag } from '../use-sheet-drag';
import { useVisibleComments } from './post-card';
import { CommentComposer, type ReplyTarget } from './comment-composer';
import { CommentItem } from './comment-item';
import { FeedSpinner } from '../home/feed-end';
import { useLiveComments, useLivePendingCount } from './live-comments';
import { commentKey } from './post-lookup';

type CommentsPanelProps = {
  post: FeedPost;
  /** The header's X (the viewer's side panel and sheet); none on the post page. */
  onClose?: () => void;
  titleId?: string;
  onReport: (comment: FeedComment) => void;
  onNavigate?: () => void;
  /** "Add a comment" instead of "Add a comment for Chidi Okafor" (opened from a profile). */
  isFromProfile?: boolean;
  /** Hides the "Comments 8" header (the post page has its own). */
  hasHeader?: boolean;
  /** A comment a notification opened (`?comment=`): scrolled to and highlighted if it's here. */
  focusCommentId?: string | null;
  /** Quick emoji over the field (the viewer's comments sheet on phones and tablets). */
  hasQuickEmoji?: boolean;
  /** A bottom sheet (phones and tablets): a grabber, and dragging the header down closes it. */
  isSheet?: boolean;
  /**
   * What the open keyboard leaves visible, in layouts where the post stays behind the
   * keyboard: the panel floats there so its field sits on top of the keyboard.
   */
  floatArea?: VisibleArea | null;
  className?: string;
  /**
   * The sheet's own list follows a frame after the sheet, so its slide starts at once (the
   * sheet keeps its height, so nothing moves).
   */
  isListDeferred?: boolean;
};

/** Top-level comments as you see them: yours added, deleted, reported or blocked ones gone. */
export function useThreadComments(post: FeedPost): FeedComment[] {
  // With the API, every comment loaded for the panel (the post itself has only the first few).
  const loaded = useFeedCache((state) => state.comments[post.id]);
  const visible = useVisibleComments(post.id, loaded ?? post.comments);
  const reported = useFeedStore((state) => state.reported);
  const blocked = useFeedStore((state) => state.blocked);
  return visible.filter(
    (entry) => !reported[commentKey(post.id, entry.id)] && !blocked[entry.authorId],
  );
}

/** "Comments 8" counts the post's comments plus the ones you added in this visit. */
export function useCommentCount(post: FeedPost): number {
  const added = useFeedStore((state) => state.addedComments);
  const deleted = useFeedStore((state) => state.deletedComments);
  const pending = useLivePendingCount(post.id);
  // With the API the post's own count is kept up to date as you comment and delete.
  const live = useFeedCache((state) => state.posts[post.id]);
  if (post.areCommentsOff) return 0;
  if (isFeedLive()) return (live ?? post).commentCount + pending;
  const yours = Object.entries(added)
    .filter(([key]) => key === post.id || key.startsWith(`${post.id}#replies#`))
    .flatMap(([, list]) => list)
    .filter((entry) => !deleted[entry.id]).length;
  return post.commentCount + yours;
}

function PanelState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-1 animate-fade-in flex-col items-center justify-center gap-2 px-8 py-12 text-center">
      <span
        aria-hidden
        className="mb-2 grid size-14 place-items-center rounded-full border-2 border-fg text-fg"
      >
        <ShellIcon name="comment" size={24} />
      </span>
      <p className="text-body-md font-semibold text-fg">{title}</p>
      <p className="max-w-[300px] text-body-sm text-fg-secondary">{body}</p>
    </div>
  );
}

/**
 * Comments (design post viewer, comments open): a "Comments 8" header with X, the list
 * with replies, and "Add a comment for Chidi Okafor" at the bottom. Empty: "No comments
 * yet". Turned off: the speech bubble and "Comments are turned off", with no field.
 */
export function CommentsPanel({
  post,
  onClose,
  titleId,
  onReport,
  onNavigate,
  isFromProfile,
  hasHeader = true,
  focusCommentId = null,
  hasQuickEmoji,
  isSheet = false,
  floatArea = null,
  isListDeferred = false,
  className,
}: CommentsPanelProps) {
  const t = useTranslations('Feed.Comments');
  const comments = useThreadComments(post);
  const count = useCommentCount(post);
  const { isLoading } = useLiveComments(post.areCommentsOff ? '' : post.id);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [justPosted, setJustPosted] = useState<ReadonlySet<string>>(new Set());
  const author = feedPerson(post.authorId);
  const isMine = post.authorId === ME_ID;
  const { handleProps: dragHandle, sheetStyle } = useSheetDrag(
    () => onClose?.(),
    isSheet && !!onClose,
  );
  const {
    isFloating,
    spacerRef,
    style: floatStyle,
  } = useFloatAboveKeyboard(floatArea, isSheet ? 0 : 12);

  let body;
  if (post.areCommentsOff) {
    body = <PanelState title={t('offTitle')} body={isMine ? t('offBodyYours') : t('offBody')} />;
  } else if (isLoading && comments.length === 0) {
    body = <FeedSpinner label={t('loading')} className="flex-1" />;
  } else if (comments.length === 0) {
    body = <PanelState title={t('emptyTitle')} body={t('emptyBody')} />;
  } else {
    body = (
      <ul
        aria-label={t('list', { name: author.name })}
        className="flex flex-col gap-[18px] px-4 py-4 lg:px-5"
      >
        {comments.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            postId={post.id}
            openThreadIds={justPosted}
            focusId={focusCommentId}
            onReply={(entry) =>
              setReplyTo({ commentId: entry.id, name: feedPerson(entry.authorId).name })
            }
            onReport={onReport}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    );
  }

  return (
    <>
      {isFloating ? (
        // Keeps the panel's place while it floats above the keyboard.
        <div ref={spacerRef} aria-hidden className={cn('invisible', className)} />
      ) : null}
      <section
        {...VIEWER_CONTENT}
        // The viewer leaves the wheel and arrow keys to the comments here.
        data-viewer-comments=""
        aria-labelledby={hasHeader ? titleId : undefined}
        style={{ ...sheetStyle, ...floatStyle }}
        className={cn('flex min-h-0 flex-col', className)}
      >
        {isSheet ? (
          <div {...dragHandle} className="flex shrink-0 cursor-grab justify-center pt-2 pb-1">
            <span aria-hidden className="h-1 w-10 rounded-[2px] bg-line-strong" />
          </div>
        ) : null}
        {hasHeader ? (
          <header
            {...dragHandle}
            className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-2.5 pl-4 lg:h-[47px] lg:pr-3.5 lg:pl-5"
          >
            <h2 id={titleId} className="flex-1 text-body-md font-medium text-fg">
              {t('title')}{' '}
              <span className="ml-1 text-[13px] font-normal text-fg-tertiary tabular-nums">
                {count}
              </span>
            </h2>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close')}
                className="grid size-9 cursor-pointer place-items-center rounded-lg text-icon-strong hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
              >
                <ShellIcon name="x" size={20} />
              </button>
            ) : null}
          </header>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {isListDeferred ? <Deferred>{body}</Deferred> : body}
        </div>
        {post.areCommentsOff ? null : (
          <CommentComposer
            postId={post.id}
            authorName={isFromProfile ? undefined : author.name}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onPosted={(id) => setJustPosted((ids) => new Set([...ids, id]))}
            hasQuickEmoji={hasQuickEmoji}
            className="shrink-0 border-t border-line"
          />
        )}
      </section>
    </>
  );
}
