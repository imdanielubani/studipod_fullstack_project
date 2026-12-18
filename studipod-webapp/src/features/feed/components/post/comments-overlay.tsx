'use client';

import { useEffect, useId, useRef } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';
import { useVisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import type { FeedOverlay } from '../../lib/feed-ui-store';
import { CommentsPanel } from './comments-panel';
import { closeOverlay, openOver, useOverlaySnapshot } from './overlay-return';
import { useFeedPost } from './post-lookup';

const DESKTOP = '(min-width: 1024px)';

/**
 * A post's comments over the Feed, opened from a card's Comment or "View all comments" (the
 * photo or reel opens the post instead). Phones and tablets: a bottom sheet with a grabber,
 * quick emoji and the field; drag it down or tap above it to close. With the keyboard open
 * the sheet fills what is still visible, so the field sits on top of the keyboard. Desktop: a
 * popup in the middle of the screen; a click outside closes it. Escape closes both.
 * Motion is simple: the sheet slides up (200ms), the popup grows in from 96% (150ms).
 */
export function CommentsOverlay() {
  const { overlay, shown } = useOverlaySnapshot('comments');
  const post = useFeedPost(shown?.postId ?? '');
  const isDesktop = useMediaQuery(DESKTOP);
  const area = useVisibleArea(!!overlay && !isDesktop);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isOpen = !!overlay && !!post;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      dialog.focus();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const close = () => closeOverlay();
  const here: FeedOverlay | null = overlay;

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      // A click on the dark backdrop around the sheet or popup closes it.
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      style={area ? { top: area.top, bottom: 'auto', height: area.height } : undefined}
      className={cn(
        'overflow-hidden bg-surface p-0 text-fg shadow-elevation-xl backdrop:bg-overlay focus:outline-none',
        isDesktop
          ? 'm-auto h-[min(720px,calc(100dvh-80px))] w-[520px] max-w-[calc(100vw-48px)] rounded-2xl open:animate-in open:ease-out open:animation-duration-150 open:zoom-in-96'
          : 'inset-x-0 top-auto bottom-0 m-0 h-[75dvh] max-h-[calc(100dvh-24px)] w-full max-w-none rounded-t-3xl open:animate-in open:ease-out open:animation-duration-200 open:slide-in-from-bottom md:h-[70dvh]',
      )}
    >
      {isOpen && post ? (
        <CommentsPanel
          key={post.id}
          post={post}
          titleId={titleId}
          onClose={close}
          onReport={(comment) => {
            if (!here) return;
            openOver(
              { kind: 'report', target: { type: 'comment', id: comment.id, parentId: post.id } },
              here,
            );
          }}
          onNavigate={() => closeOverlay({ isFinal: true })}
          hasQuickEmoji={!isDesktop}
          isSheet={!isDesktop}
          isListDeferred
          className="size-full pb-[env(safe-area-inset-bottom)]"
        />
      ) : null}
    </dialog>
  );
}
