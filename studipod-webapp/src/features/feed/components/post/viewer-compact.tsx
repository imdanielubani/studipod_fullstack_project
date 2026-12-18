'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from 'react';

import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { useKeyboardLayout } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { feedPerson } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import { isOtherButton, VIEWER_CONTENT } from '../backdrop-close';
import { ON_DARK_FOCUS, SoundButton } from '../reels/reel-controls';
import { CommentComposer } from './comment-composer';
import { CommentsPanel, useCommentCount } from './comments-panel';
import { ASPECT_CLASS, isRemoteMedia, PostMedia } from './post-media';
import { isTextPost, TextPostSurface } from './text-post';
import { AuthorBlock, CloseButton, ViewerRail } from './viewer-parts';
import {
  closeForNavigation,
  coverOf,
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
 * with the actions beside it. Comments: the photo shrinks to the top and the comments sheet
 * fills the rest with quick emoji and the field; the keyboard pushes it all up.
 */
export function CompactViewer({ post, overlay, handlers, nav }: CompactViewerProps) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardLayout();
  const isCommentsOpen = handlers.commentsOpen;
  const indexRef = useRef(nav.index);
  const wasCommentsOpen = useRef(isCommentsOpen);
  useEffect(() => {
    indexRef.current = nav.index;
  });

  // Opens at the post that was tapped; back from comments, at the one that was showing, with
  // focus on it (the Comments button that opened them is gone with the list).
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller && !isCommentsOpen) {
      scroller.scrollTop = indexRef.current * scroller.clientHeight;
      if (wasCommentsOpen.current) {
        scroller.querySelector<HTMLElement>('section:not([inert])')?.focus({ preventScroll: true });
      }
    }
    wasCommentsOpen.current = isCommentsOpen;
  }, [isCommentsOpen]);

  // The list changes height when the keyboard opens or closes, and a post can leave it: keep
  // the post that is showing in place so the visible slide is always the active one.
  const postIds = nav.posts.map((entry) => entry.id).join('');
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    const align = () => {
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

  return (
    <div
      style={keyboard.shrinkStyle}
      className="relative flex size-full flex-col pt-[env(safe-area-inset-top)]"
    >
      {isCommentsOpen ? (
        <>
          <CommentsPreview post={post} onClose={() => handlers.setCommentsOpen(false)} />
          <CommentsPanel
            key={post.id}
            post={post}
            titleId={titleId}
            isFromProfile={overlay.fromProfile}
            onClose={() => handlers.setCommentsOpen(false)}
            onReport={handlers.onReport}
            onNavigate={closeForNavigation}
            hasQuickEmoji
            isSheet
            floatArea={keyboard.floatArea}
            className="h-[62%] max-h-[640px] min-h-[min(300px,100%)] shrink-0 animate-in rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] text-fg shadow-elevation-xl ease-out animation-duration-200 slide-in-from-bottom md:h-[58%]"
          />
        </>
      ) : (
        <>
          <div className="flex h-14 shrink-0 items-start pt-2.5 pl-2 md:h-[72px]">
            <CloseButton label={t('close')} />
          </div>
          <div
            ref={scrollerRef}
            onScroll={(event) => nav.settle(indexFrom(event.currentTarget))}
            className="scrollbar-none min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain"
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
                  overlay={overlay}
                  handlers={handlers}
                />
              ),
            )}
          </div>
          {post.areCommentsOff ? (
            <div className="h-[max(12px,env(safe-area-inset-bottom))]" />
          ) : (
            <div {...VIEWER_CONTENT}>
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
        </>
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
  overlay,
  handlers,
}: {
  post: FeedPost;
  label: string | undefined;
  isActive: boolean;
  overlay: ViewerOverlay;
  handlers: Handlers;
}) {
  const commentCount = useCommentCount(post);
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
      className="relative flex h-full snap-start snap-always focus:outline-none md:items-end md:justify-center md:gap-5 md:px-6 md:pb-[22px]"
    >
      <div
        {...cardContent}
        className={cn(
          'flex min-h-0 flex-1 flex-col md:h-full md:w-[min(584px,calc(100%-140px))] md:flex-none md:overflow-hidden md:rounded-2xl md:bg-[#0b0f19]',
          GROW_IN,
        )}
      >
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div
            {...phoneContent}
            style={ratio}
            className="w-[min(100%,calc((100dvh-300px)*var(--ratio)))] md:w-[min(100%,calc((100dvh-320px)*var(--ratio)))]"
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
          </div>
        </div>
        <div {...phoneContent} className="shrink-0">
          <AuthorBlock
            post={post}
            isFromProfile={overlay.fromProfile}
            onNavigate={closeForNavigation}
            className="px-4 pt-4 pr-[72px] pb-[22px] md:pr-4 md:pb-4"
          />
        </div>
      </div>
      <ViewerRail
        post={post}
        commentCount={commentCount}
        onComments={() => handlers.setCommentsOpen(true)}
        onSend={handlers.onSend}
        onMore={handlers.onMore}
        className="absolute right-2.5 bottom-[22px] md:static md:shrink-0"
      />
    </section>
  );
}

/**
 * The open post, small, above the comments sheet: its first photo (or video still, with
 * sound at the bottom right) in a rounded card. Tapping it closes the comments.
 */
function CommentsPreview({ post, onClose }: { post: FeedPost; onClose: () => void }) {
  const t = useTranslations('Feed.Comments');
  const cover = coverOf(post);
  const ratio = RATIO[post.aspect];
  const isVideo = post.media[0]?.kind === 'video';
  const previewRef = useRef<HTMLButtonElement>(null);
  return (
    <div
      {...VIEWER_CONTENT}
      // Anywhere above the sheet, the post or the dark around it, closes the comments.
      onClick={(event) => {
        if (!isOtherButton(event.target, previewRef.current)) onClose();
      }}
      className="relative flex min-h-0 flex-1 animate-in items-center justify-center px-4 pt-3 pb-3 ease-out animation-duration-200 zoom-in-110"
    >
      {/* Measures the space so the card keeps the post's shape, however wide or tall. */}
      <div className="[container-type:size] grid size-full place-items-center">
        <button
          ref={previewRef}
          type="button"
          aria-label={t('backToPost')}
          style={{ aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio}))` }}
          className={cn(
            'relative cursor-pointer overflow-hidden rounded-2xl bg-[#0b0f19]',
            ON_DARK_FOCUS,
          )}
        >
          {isTextPost(post) ? (
            <span
              aria-hidden
              className="absolute inset-0 overflow-hidden bg-brand-soft p-4 text-left text-body-md text-fg"
            >
              <span className="line-clamp-6 whitespace-pre-line">{post.caption}</span>
            </span>
          ) : cover?.src ? (
            <Image
              unoptimized={isRemoteMedia(cover.src)}
              src={cover.src}
              alt=""
              fill
              sizes="(min-width: 768px) 420px, 90vw"
              className="object-cover"
            />
          ) : null}
        </button>
      </div>
      {isVideo ? <SoundButton className="absolute right-4 bottom-3 size-10" /> : null}
    </div>
  );
}
