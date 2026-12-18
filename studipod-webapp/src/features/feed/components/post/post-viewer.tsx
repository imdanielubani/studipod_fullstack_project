'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedOverlay } from '../../lib/feed-ui-store';
import { feedPerson } from '../../lib/sample-feed';
import { isBackdropClick, VIEWER_CONTENT } from '../backdrop-close';
import { closeOverlay, useOverlaySnapshot, useViewerBehind } from './overlay-return';
import { useFeedPost } from './post-lookup';
import { PostUnavailable } from './post-unavailable';
import { ViewerLayout } from './viewer-layout';
import { CloseButton } from './viewer-parts';

type ViewerOverlay = Extract<FeedOverlay, { kind: 'viewer' }>;

/**
 * The full-screen dark surface the viewer sits on (design "Overlay / Post viewer"). A native
 * modal <dialog>, so focus stays inside and Escape closes it; a click on the background
 * closes it too. It fades in over 200ms and out over 150ms.
 */
function ViewerSurface({
  open,
  label,
  onDismiss,
  children,
}: {
  open: boolean;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setIsClosing(!open);
  }

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        dialog.focus();
      }
      return undefined;
    }
    if (!dialog.open) return undefined;
    let isCancelled = false;
    const animations = dialog.getAnimations?.() ?? [];
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (isCancelled) return;
      dialog.close();
      setIsClosing(false);
    });
    return () => {
      isCancelled = true;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      // Tablet and desktop: clicking the dark space around the post closes it, like the X.
      onClick={(event) => {
        if (open && isBackdropClick(event)) onDismiss();
      }}
      data-closing={isClosing || undefined}
      className={cn(
        'fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden p-0 text-white focus:outline-none',
        'bg-[radial-gradient(120%_80%_at_50%_0%,#1e293b_0%,#0b1220_55%,#050a17_100%)] backdrop:bg-[#050a17]',
        'open:animate-in open:animation-duration-200 open:fade-in-0',
        'data-closing:animate-out data-closing:duration-150 data-closing:fade-out-0 data-closing:fill-mode-forwards',
      )}
    >
      {open || isClosing ? children : null}
    </dialog>
  );
}

function ViewerBody({ overlay }: { overlay: ViewerOverlay }) {
  const post = useFeedPost(overlay.postId);
  const isBlocked = useFeedStore((state) => (post ? !!state.blocked[post.authorId] : false));
  const t = useTranslations('Feed.Viewer');

  if (!post || isBlocked) {
    return (
      <div className="relative grid size-full place-items-center p-4">
        <CloseButton
          label={t('close')}
          className="absolute top-4 left-4 lg:top-10 lg:right-16 lg:left-auto"
        />
        <div {...VIEWER_CONTENT}>
          <PostUnavailable onDark onBack={() => closeOverlay({ isFinal: true })} />
        </div>
      </div>
    );
  }
  return <ViewerLayout post={post} overlay={overlay} />;
}

/**
 * Post viewer (design 20B section 7): opening a post shows it full screen on a dark
 * background, like reels. Desktop: the photo in a rounded column that grows in over 300ms,
 * the actions beside it and, with Comments, a white panel on the right. Tablet and phone:
 * the photo edge to edge with the actions over it, and comments in a bottom sheet.
 */
export function PostViewerOverlay() {
  const t = useTranslations('Feed.Viewer');
  const { overlay: openViewer, shown: lastShown } = useOverlaySnapshot('viewer');
  // Send or Report opened from the viewer: the post stays on screen behind the popup.
  const behind = useViewerBehind();
  const overlay = openViewer ?? behind;
  const shown = overlay ?? lastShown;
  const post = useFeedPost(shown?.postId ?? '');
  const name = post ? feedPerson(post.authorId).name : '';
  return (
    <ViewerSurface
      open={!!overlay}
      label={t('label', { name })}
      onDismiss={() => closeOverlay({ isFinal: true })}
    >
      {shown ? (
        // A list of posts keeps one viewer while it moves through them.
        <ViewerBody key={shown.sequence?.join(' ') ?? shown.postId} overlay={shown} />
      ) : null}
    </ViewerSurface>
  );
}
