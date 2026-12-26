'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from 'react';

import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { useKeyboardInset, useVisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { feedPerson } from '../../lib/feed-people';
import type { FeedPost } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ON_DARK_FOCUS, SoundButton } from '../reels/reel-controls';
import { CommentComposer } from './comment-composer';
import { CommentsPanel, useCommentCount } from './comments-panel';
import { ASPECT_CLASS, PostMedia } from './post-media';
import { isTextPost, TextPostSurface } from './text-post';
import { AuthorBlock, CloseButton, ViewerRail } from './viewer-parts';
import {
  closeForNavigation,
  GROW_IN,
  RATIO,
  type Handlers,
  type Navigation,
  type ViewerOverlay,
} from './viewer-shared';

type CompactViewerProps = {
  post: FeedPost;
  overlay: ViewerOverlay;
  handlers: Handlers;
  nav: Navigation;
};

/** Which post fills the list now (each is exactly one list-height tall). */
function indexFrom(scroller: HTMLElement): number {
  return Math.round(scroller.scrollTop / Math.max(1, scroller.clientHeight));
}

/**
 * Tablet and phone. The posts sit one under another and snap one at a time, so a swipe up
 * or down moves to the next or previous post (the Feed's, or the profile's the post came
 * from). Phones: the photo edge to edge with the actions over it. Tablets: a rounded card
 * with the actions beside it. Comments: the same post shrinks to the top (a video keeps
 * playing) and the comments sheet fills the rest with quick emoji and the field. The keyboard
 * never resizes the post: the fields ride on top of it while the post stays behind.
 */
export function CompactViewer({ post, overlay, handlers, nav }: CompactViewerProps) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const keyboardArea = useVisibleArea();
  const keyboardInset = useKeyboardInset();
  const isCommentsOpen = handlers.commentsOpen;
  const closeComments = () => handlers.setCommentsOpen(false);
  const indexRef = useRef(nav.index);
  const wasCommentsOpen = useRef(isCommentsOpen);
  // The list's height when it last settled (see onListScroll).
  const listHeight = useRef(0);
  useEffect(() => {
    indexRef.current = nav.index;
  });

  // Opens at the post that was tapped; back from comments, at the one that was showing, with
  // focus on it (the Comments button that opened them is gone with the list).
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      listHeight.current = scroller.clientHeight;
      scroller.scrollTop = indexRef.current * scroller.clientHeight;
    }
    if (scroller && !isCommentsOpen) {
      if (wasCommentsOpen.current) {
        scroller.querySelector<HTMLElement>('section:not([inert])')?.focus({ preventScroll: true });
      }
    }
    wasCommentsOpen.current = isCommentsOpen;
  }, [isCommentsOpen]);

  // The list changes height when comments open or close (or the page resizes), and a post can
  // leave it: keep the post that is showing in place so the visible slide is always the
  // active one.
  const postIds = nav.posts.map((entry) => entry.id).join('');
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const align = () => {
      listHeight.current = scroller.clientHeight;
      const target = indexRef.current * scroller.clientHeight;
      if (Math.abs(scroller.scrollTop - target) > 1) scroller.scrollTop = target;
    };
    align();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(align);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [isCommentsOpen, postIds]);

  const authorName = overlay.fromProfile ? undefined : feedPerson(post.authorId).name;

  // A resize (comments opening, a browser that resizes the page for the keyboard, turning
  // the device) makes the browser scroll the list itself: that is never a swipe to a new post.
  const onListScroll = (scroller: HTMLElement) => {
    if (scroller.clientHeight !== listHeight.current) {
      listHeight.current = scroller.clientHeight;
      scroller.scrollTop = indexRef.current * scroller.clientHeight;
      return;
    }
    // Held on the shrunk post while comments are open.
    if (!isCommentsOpen) nav.settle(indexFrom(scroller));
  };

  return (
    <div className="relative flex size-full flex-col pt-[env(safe-area-inset-top)]">
      {isCommentsOpen ? null : (
        <div className="flex h-14 shrink-0 items-start pt-2.5 pl-2 md:h-[72px]">
          <CloseButton label={t('close')} />
        </div>
      )}
      {/* The list stays while comments are open, so a video in it never stops or restarts. */}
      <div
        ref={scrollerRef}
        onScroll={(event) => onListScroll(event.currentTarget)}
        className={cn(
          'scrollbar-none min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain',
          isCommentsOpen && 'overflow-hidden',
        )}
      >
        {nav.posts.map((entry, position) =>
          // Only the posts near the one showing are built, so the viewer opens at once
          // however long the list is; the rest keep their place as empty pages.
          Math.abs(position - nav.index) > NEARBY_SLIDES ? (
            <div key={entry.id} aria-hidden className="h-full snap-start snap-always" />
          ) : (
            <CompactSlide
              key={entry.id}
              post={entry}
              label={
                nav.posts.length > 1
                  ? t('postOf', { index: position + 1, total: nav.posts.length })
                  : undefined
              }
              isActive={position === nav.index}
              isShrunk={isCommentsOpen}
              onShrunkClose={closeComments}
              overlay={overlay}
              handlers={handlers}
            />
          ),
        )}
      </div>
      {isCommentsOpen ? (
        <CommentsPanel
          key={post.id}
          post={post}
          titleId={titleId}
          isFromProfile={overlay.fromProfile}
          onClose={closeComments}
          onReport={handlers.onReport}
          onNavigate={closeForNavigation}
          hasQuickEmoji
          isSheet
          floatArea={keyboardArea}
          className="h-[62%] max-h-[640px] min-h-[min(300px,100%)] shrink-0 animate-in rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] text-fg shadow-elevation-xl ease-out animation-duration-200 slide-in-from-bottom md:h-[58%]"
        />
      ) : post.areCommentsOff ? (
        <div className="h-[max(12px,env(safe-area-inset-bottom))]" />
      ) : (
        // With the keyboard open it rides on top of it; the post stays put behind.
        <div
          {...VIEWER_CONTENT}
          data-testid="post-comment-bar"
          style={
            keyboardInset > 0
              ? { transform: `translateY(-${keyboardInset}px)`, background: '#0b0f19' }
              : undefined
          }
          className="relative z-30 transition-transform duration-[180ms] ease-out motion-reduce:transition-none"
        >
          <CommentComposer
            key={post.id}
            postId={post.id}
            authorName={authorName}
            isOnDark
            onPosted={() => handlers.setCommentsOpen(true)}
            className="shrink-0 pb-[max(12px,env(safe-area-inset-bottom))]"
          />
        </div>
      )}
    </div>
  );
}

/** One post in the list: its photos and caption, with the actions over or beside them. */
/** Posts either side of the one showing that are built ahead, so a swipe never lands on a blank page. */
const NEARBY_SLIDES = 2;

function CompactSlide({
  post,
  label,
  isActive,
  isShrunk,
  onShrunkClose,
  overlay,
  handlers,
}: {
  post: FeedPost;
  label: string | undefined;
  isActive: boolean;
  /**
   * Comments open: the post shrinks to a rounded card above the sheet (a video keeps playing)
   * and tapping it, or the dark around it, closes the comments.
   */
  isShrunk: boolean;
  onShrunkClose: () => void;
  overlay: ViewerOverlay;
  handlers: Handlers;
}) {
  const t = useTranslations('Feed.Comments');
  const commentCount = useCommentCount(post);
  const isVideo = post.media[0]?.kind === 'video';
  const ratio = { '--ratio': RATIO[post.aspect] } as CSSProperties;
  // Tablets show the post as a card, phones edge to edge: the dark around it is background.
  const isCard = useMediaQuery(TABLET_UP);
  const cardContent = isCard ? VIEWER_CONTENT : {};
  const phoneContent = isCard ? {} : VIEWER_CONTENT;
  return (
    <section
      aria-label={label}
      aria-hidden={!isActive || undefined}
      inert={!isActive}
      tabIndex={-1}
      // Shrunk: anywhere above the sheet, the post or the dark around it, closes the comments.
      onClick={
        isShrunk
          ? (event) => {
              event.stopPropagation();
              onShrunkClose();
            }
          : undefined
      }
      className={cn(
        'relative flex h-full snap-start snap-always focus:outline-none',
        isShrunk ? 'px-4 py-3' : 'md:items-end md:justify-center md:gap-5 md:px-6 md:pb-[22px]',
      )}
    >
      <div
        {...cardContent}
        className={cn(
          'flex min-h-0 flex-1 flex-col',
          !isShrunk &&
            'md:h-full md:w-[min(584px,calc(100%-140px))] md:flex-none md:overflow-hidden md:rounded-2xl md:bg-[#0b0f19]',
          GROW_IN,
        )}
      >
        <div
          className={cn(
            'flex min-h-0 flex-1 items-center justify-center',
            // Measures the space so the card keeps the post's shape, however little is left.
            isShrunk && '[container-type:size]',
          )}
        >
          <div
            {...phoneContent}
            style={
              isShrunk
                ? { ...ratio, width: `min(100cqw, calc(100cqh * ${RATIO[post.aspect]}))` }
                : ratio
            }
            className={cn(
              'relative w-[min(100%,calc((100dvh-300px)*var(--ratio)))] md:w-[min(100%,calc((100dvh-320px)*var(--ratio)))]',
              isShrunk &&
                'animate-in overflow-hidden rounded-2xl ease-out animation-duration-200 zoom-in-110',
            )}
          >
            {isTextPost(post) ? (
              <TextPostSurface text={post.caption} className={ASPECT_CLASS[post.aspect]} />
            ) : (
              <PostMedia
                media={post.media}
                aspect={post.aspect}
                sizes="(min-width: 768px) 584px, 100vw"
                isPriority={isActive}
              />
            )}
            {isShrunk ? (
              <>
                <button
                  type="button"
                  aria-label={t('backToPost')}
                  className={cn('absolute inset-0 z-10 cursor-pointer rounded-2xl', ON_DARK_FOCUS)}
                />
                {isVideo ? (
                  <SoundButton className="absolute right-3 bottom-3 z-20 size-10" />
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {isShrunk ? null : (
          <div {...phoneContent} className="shrink-0">
            <AuthorBlock
              post={post}
              isFromProfile={overlay.fromProfile}
              onNavigate={closeForNavigation}
              className="px-4 pt-4 pr-[72px] pb-[22px] md:pr-4 md:pb-4"
            />
          </div>
        )}
      </div>
      {isShrunk ? null : (
        <ViewerRail
          post={post}
          commentCount={commentCount}
          onComments={() => handlers.setCommentsOpen(true)}
          onSend={handlers.onSend}
          onMore={handlers.onMore}
          className="absolute right-2.5 bottom-[22px] md:static md:shrink-0"
        />
      )}
    </section>
  );
}
