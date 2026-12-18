'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useKeyboardLayout } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import type { FeedPost } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ScreenButton } from '../reels/reel-controls';
import { usePostMenuItems } from '../safety/post-menu-items';
import { ActionMenu } from './action-menu';
import { CommentsPanel, useCommentCount } from './comments-panel';
import { openOver } from './overlay-return';
import { PostMedia } from './post-media';
import { isTextPost, TEXT_POST_ATTRIBUTE, TextPostSurface } from './text-post';
import { CompactViewer } from './viewer-compact';
import { AuthorBlock, CloseButton, ViewerRail } from './viewer-parts';
import { useViewerSequence } from './viewer-sequence';
import {
  closeForNavigation,
  GROW_IN,
  RATIO,
  type Handlers,
  type Navigation,
  type ViewerOverlay,
} from './viewer-shared';

const DESKTOP = '(min-width: 1024px)';

/** One wheel gesture moves one post; events closer together than this belong to it. */
const WHEEL_GAP_MS = 300;

/** Wheel and keys move between posts, except over the comments or in a field. */
const KEEPS_WHEEL = `[data-viewer-comments], [${TEXT_POST_ATTRIBUTE}], input, textarea`;

/**
 * Desktop: rounded photo column, actions beside it, comments panel on the right. With more
 * than one post, up and down buttons at the right (and the arrow keys or the wheel) move to
 * the previous or next post.
 */
function DesktopViewer({
  post,
  overlay,
  handlers,
  nav,
}: {
  post: FeedPost;
  overlay: ViewerOverlay;
  handlers: Handlers;
  nav: Navigation;
}) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const commentCount = useCommentCount(post);
  const hasSiblings = nav.posts.length > 1;
  const goToRef = useRef(nav.goTo);
  const indexRef = useRef(nav.index);
  // Tablets in landscape: the post stays behind the keyboard and the comments sit above it.
  const keyboard = useKeyboardLayout(handlers.commentsOpen);
  useEffect(() => {
    goToRef.current = nav.goTo;
    indexRef.current = nav.index;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !hasSiblings) return undefined;
    let lastWheel = 0;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (event.target instanceof Element && event.target.closest(KEEPS_WHEEL)) return;
      event.preventDefault();
      const now = performance.now();
      const isSameGesture = now - lastWheel < WHEEL_GAP_MS;
      lastWheel = now;
      if (isSameGesture || Math.abs(event.deltaY) < 4) return;
      goToRef.current(indexRef.current + (event.deltaY > 0 ? 1 : -1));
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [hasSiblings]);

  // Keys work wherever focus is in the viewer, including the viewer itself after a click on
  // the photo, but not in a field, the comments or a menu opened over it.
  useEffect(() => {
    const layer = rootRef.current?.closest('dialog');
    if (!layer || !hasSiblings) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || !layer.contains(target)) return;
      if (target.closest(`${KEEPS_WHEEL}, [role="menu"], [role="listbox"]`)) return;
      const step =
        event.key === 'ArrowDown' || event.key === 'PageDown'
          ? 1
          : event.key === 'ArrowUp' || event.key === 'PageUp'
            ? -1
            : 0;
      if (!step) return;
      event.preventDefault();
      goToRef.current(indexRef.current + step);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [hasSiblings]);

  const ratio = { '--ratio': RATIO[post.aspect] } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative flex size-full items-center justify-center px-6 py-12 xl:px-16',
        // Without comments the photo sits in the middle and the actions hang beside it.
        !handlers.commentsOpen && 'pl-[96px] xl:pl-[136px]',
      )}
    >
      <CloseButton label={t('close')} className="absolute top-7 right-[33px] lg:size-13" />
      <div className="flex h-full max-h-[900px] items-end gap-6">
        <section
          key={post.id}
          {...VIEWER_CONTENT}
          aria-label={
            hasSiblings ? t('postOf', { index: nav.index + 1, total: nav.posts.length }) : undefined
          }
          style={ratio}
          className={cn(
            'flex h-full w-[min(506px,calc((100dvh-320px)*var(--ratio)))] min-w-[340px] flex-col overflow-hidden rounded-2xl bg-[#0b0f19] shadow-elevation-xl',
            GROW_IN,
          )}
        >
          <div className="flex min-h-0 flex-1 items-center">
            {isTextPost(post) ? (
              <TextPostSurface text={post.caption} />
            ) : (
              <PostMedia media={post.media} aspect={post.aspect} sizes="506px" isPriority />
            )}
          </div>
          <AuthorBlock
            post={post}
            isFromProfile={overlay.fromProfile}
            onNavigate={closeForNavigation}
            className="p-4 pt-5 pr-14"
          />
        </section>
        <ViewerRail
          post={post}
          commentCount={commentCount}
          onComments={() => handlers.setCommentsOpen(!handlers.commentsOpen)}
          onSend={handlers.onSend}
          onMore={handlers.onMore}
          className="mb-[52px] shrink-0"
        />
      </div>
      {handlers.commentsOpen ? (
        <CommentsPanel
          key={post.id}
          post={post}
          titleId={titleId}
          isFromProfile={overlay.fromProfile}
          onClose={() => handlers.setCommentsOpen(false)}
          onReport={handlers.onReport}
          onNavigate={closeForNavigation}
          floatArea={keyboard.floatArea}
          className="ml-8 h-full max-h-[900px] w-[360px] shrink-0 animate-in overflow-hidden rounded-2xl bg-surface text-fg shadow-elevation-xl animation-duration-200 slide-in-from-right-4 xl:w-[460px]"
        />
      ) : null}
      {hasSiblings && !handlers.commentsOpen ? (
        <div
          {...VIEWER_CONTENT}
          className="absolute top-1/2 right-[33px] flex -translate-y-1/2 flex-col gap-4"
        >
          <ScreenButton
            label={t('previousPost')}
            onClick={() => nav.goTo(nav.index - 1)}
            isDisabled={nav.index === 0}
            className="size-[52px] bg-white/10 hover:bg-white/15"
          >
            <ShellIcon name="chev" size={24} className="rotate-180" />
          </ScreenButton>
          <ScreenButton
            label={t('nextPost')}
            onClick={() => nav.goTo(nav.index + 1)}
            isDisabled={nav.index === nav.posts.length - 1}
            className="size-[52px] bg-white/10 hover:bg-white/15"
          >
            <ShellIcon name="chev" size={24} />
          </ScreenButton>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Lays the viewer out for the screen, and wires its actions: Send and Report open their
 * popups over the viewer and come back to it (on the post that was showing), ⋯ opens
 * "Post options". Keeps track of which of the opened list's posts is showing.
 */
export function ViewerLayout({
  post: opened,
  overlay,
}: {
  post: FeedPost;
  overlay: ViewerOverlay;
}) {
  const t = useTranslations('Feed.Viewer');
  const isDesktop = useMediaQuery(DESKTOP);
  const posts = useViewerSequence(overlay, opened);
  const [activeId, setActiveId] = useState(opened.id);
  const [commentsOpen, setCommentsOpen] = useState(!!overlay.showComments);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // A post that leaves the list (deleted, hidden) hands over to the opened one.
  const found = posts.findIndex((entry) => entry.id === activeId);
  const index =
    found >= 0
      ? found
      : Math.max(
          0,
          posts.findIndex((entry) => entry.id === opened.id),
        );
  const post = posts[index] ?? opened;
  const here: ViewerOverlay = { ...overlay, postId: post.id, showComments: commentsOpen };
  const menuItems = usePostMenuItems(post, { variant: 'viewer', returnTo: here });

  const show = (next: number) => {
    const target = posts[Math.max(0, Math.min(posts.length - 1, next))];
    if (target && target.id !== post.id) setActiveId(target.id);
  };
  const nav: Navigation = { posts, index, goTo: show, settle: show };

  const handlers: Handlers = {
    commentsOpen,
    setCommentsOpen,
    onSend: () =>
      openOver({ kind: 'share', target: { type: 'post', id: post.id }, isFromViewer: true }, here),
    onMore: () => setIsMenuOpen(true),
    onReport: (comment) =>
      openOver(
        { kind: 'report', target: { type: 'comment', id: comment.id, parentId: post.id } },
        here,
      ),
  };

  return (
    <>
      {isDesktop ? (
        <DesktopViewer post={post} overlay={overlay} handlers={handlers} nav={nav} />
      ) : (
        <CompactViewer post={post} overlay={overlay} handlers={handlers} nav={nav} />
      )}
      <ActionMenu
        open={isMenuOpen}
        label={t('more')}
        items={menuItems}
        cancelLabel={t('cancel')}
        onClose={() => setIsMenuOpen(false)}
      />
    </>
  );
}
