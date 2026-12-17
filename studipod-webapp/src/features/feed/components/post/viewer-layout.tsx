'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type CSSProperties } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import type { FeedOverlay } from '../../lib/feed-ui-store';
import { feedPerson } from '../../lib/sample-feed';
import type { AspectRatio, FeedComment, FeedPost } from '../../lib/types';
import { usePostMenuItems } from '../safety/post-menu-items';
import { ActionMenu } from './action-menu';
import { CommentComposer } from './comment-composer';
import { CommentsPanel, useCommentCount } from './comments-panel';
import { closeOverlay, openOver } from './overlay-return';
import { PostMedia } from './post-media';
import { AuthorBlock, CloseButton, ViewerRail } from './viewer-parts';

type ViewerOverlay = Extract<FeedOverlay, { kind: 'viewer' }>;

const DESKTOP = '(min-width: 1024px)';
const PHONE_UP = '(min-width: 768px)';

/** Width over height, so the photo column fits the screen height. */
const RATIO: Readonly<Record<AspectRatio, number>> = { '1:1': 1, '4:5': 0.8, '16:9': 16 / 9 };

/** Grows the photo in from 95% over 300ms (design motion notes: photo viewer). */
const GROW_IN = 'animate-in fade-in-0 zoom-in-95 animation-duration-300 ease-out';

type Handlers = {
  commentsOpen: boolean;
  setCommentsOpen: (isOpen: boolean) => void;
  onSend: () => void;
  onMore: (button: HTMLElement) => void;
  onReport: (comment: FeedComment) => void;
};

/** Leaving for a profile closes the viewer; the profile page then shows behind nothing. */
const closeForNavigation = () => closeOverlay({ isFinal: true });

/** Desktop: rounded photo column, actions beside it, comments panel on the right. */
function DesktopViewer({
  post,
  overlay,
  handlers,
}: {
  post: FeedPost;
  overlay: ViewerOverlay;
  handlers: Handlers;
}) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  const commentCount = useCommentCount(post);
  const ratio = { '--ratio': RATIO[post.aspect] } as CSSProperties;
  return (
    <div
      className={cn(
        'relative flex size-full items-center justify-center px-6 py-12 xl:px-16',
        // Without comments the photo sits in the middle and the actions hang beside it.
        !handlers.commentsOpen && 'pl-[96px] xl:pl-[136px]',
      )}
    >
      <CloseButton label={t('close')} className="absolute top-7 right-[33px] lg:size-13" />
      <div className="flex h-full max-h-[900px] items-end gap-6">
        <section
          style={ratio}
          className={cn(
            'flex h-full w-[min(506px,calc((100dvh-320px)*var(--ratio)))] min-w-[340px] flex-col overflow-hidden rounded-2xl bg-[#0b0f19] shadow-elevation-xl',
            GROW_IN,
          )}
        >
          <div className="flex min-h-0 flex-1 items-center">
            <PostMedia media={post.media} aspect={post.aspect} sizes="506px" isPriority />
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
          post={post}
          titleId={titleId}
          isFromProfile={overlay.fromProfile}
          onClose={() => handlers.setCommentsOpen(false)}
          onReport={handlers.onReport}
          onNavigate={closeForNavigation}
          className="ml-8 h-full max-h-[900px] w-[360px] shrink-0 animate-in overflow-hidden rounded-2xl bg-surface text-fg shadow-elevation-xl animation-duration-200 fade-in-0 slide-in-from-right-4 xl:w-[460px]"
        />
      ) : null}
    </div>
  );
}

/** Tablet and phone: the photo edge to edge, actions over it, comments in a bottom sheet. */
function CompactViewer({
  post,
  overlay,
  handlers,
}: {
  post: FeedPost;
  overlay: ViewerOverlay;
  handlers: Handlers;
}) {
  const t = useTranslations('Feed.Viewer');
  const titleId = useId();
  const isTablet = useMediaQuery(PHONE_UP);
  const commentCount = useCommentCount(post);
  const ratio = { '--ratio': RATIO[post.aspect] } as CSSProperties;

  return (
    <div className="relative flex size-full flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 shrink-0 items-start pt-2.5 pl-2 md:h-[72px]">
        <CloseButton label={t('close')} />
      </div>
      {/* Phones: the photo edge to edge with the actions over the caption. Tablets: a
          rounded card with the actions beside it. */}
      <div className="relative flex min-h-0 flex-1 md:items-end md:justify-center md:gap-5 md:px-6 md:pb-[22px]">
        <section
          className={cn(
            'flex min-h-0 flex-1 flex-col md:h-full md:w-[min(584px,calc(100%-140px))] md:flex-none md:overflow-hidden md:rounded-2xl md:bg-[#0b0f19]',
            GROW_IN,
          )}
        >
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div
              style={ratio}
              className="w-[min(100%,calc((100dvh-300px)*var(--ratio)))] md:w-[min(100%,calc((100dvh-320px)*var(--ratio)))]"
            >
              <PostMedia
                media={post.media}
                aspect={post.aspect}
                sizes="(min-width: 768px) 584px, 100vw"
                isPriority
              />
            </div>
          </div>
          <AuthorBlock
            post={post}
            canFold={!isTablet}
            isFromProfile={overlay.fromProfile}
            onNavigate={closeForNavigation}
            className="shrink-0 px-4 pt-4 pr-[72px] pb-[22px] md:pr-4 md:pb-4"
          />
        </section>
        <ViewerRail
          post={post}
          commentCount={commentCount}
          onComments={() => handlers.setCommentsOpen(true)}
          onSend={handlers.onSend}
          onMore={handlers.onMore}
          className="absolute right-2.5 bottom-[22px] md:static md:shrink-0"
        />
      </div>
      {post.areCommentsOff ? (
        <div className="h-[max(12px,env(safe-area-inset-bottom))]" />
      ) : (
        <CommentComposer
          postId={post.id}
          authorName={overlay.fromProfile ? undefined : feedPerson(post.authorId).name}
          isOnDark
          onPosted={() => handlers.setCommentsOpen(true)}
          className="shrink-0 pb-[max(12px,env(safe-area-inset-bottom))]"
        />
      )}
      {handlers.commentsOpen ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => handlers.setCommentsOpen(false)}
            className="absolute inset-0 animate-in cursor-default bg-black/50 animation-duration-200 fade-in-0"
          />
          <CommentsPanel
            post={post}
            titleId={titleId}
            isFromProfile={overlay.fromProfile}
            onClose={() => handlers.setCommentsOpen(false)}
            onReport={handlers.onReport}
            onNavigate={closeForNavigation}
            className="absolute inset-x-0 bottom-0 h-[455px] max-h-[80%] animate-in rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] text-fg shadow-elevation-xl ease-drawer animation-duration-280 slide-in-from-bottom md:h-[441px]"
          />
        </>
      ) : null}
    </div>
  );
}

/**
 * Lays the viewer out for the screen, and wires its actions: Send and Report open their
 * popups over the viewer and come back to it, ⋯ opens "Post options".
 */
export function ViewerLayout({ post, overlay }: { post: FeedPost; overlay: ViewerOverlay }) {
  const t = useTranslations('Feed.Viewer');
  const isDesktop = useMediaQuery(DESKTOP);
  const [commentsOpen, setCommentsOpen] = useState(!!overlay.showComments);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const here: ViewerOverlay = { ...overlay, showComments: commentsOpen };
  const menuItems = usePostMenuItems(post, { variant: 'viewer', returnTo: here });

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
        <DesktopViewer post={post} overlay={overlay} handlers={handlers} />
      ) : (
        <CompactViewer post={post} overlay={overlay} handlers={handlers} />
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
