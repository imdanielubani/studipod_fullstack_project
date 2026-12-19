'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useKeyboardInset, useVisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { useFeedPostQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import type { FeedReel } from '../../lib/types';
import { isBackdropClick, VIEWER_CONTENT } from '../backdrop-close';
import { focusVisibleCommentInput, ReelCommentInput, type ReplyTarget } from './reel-comment-input';
import { ReelCommentsPanel } from './reel-comments-panel';
import { ScreenButton } from './reel-controls';
import { clampIndex, isReelVisible, type ReelsPreview, type ReelsTab } from './reel-data';
import { usePresence, useReelComments } from './reel-hooks';
import { useTabReels, type ReelsLoad } from './reel-live';
import { ReelOptions } from './reel-options';
import { ReelSlide } from './reel-slide';
import { ReelsScreen } from './reels-screen';
import { ReelsLoading, ReelsMessage, ReelsStateButton } from './reels-states';
import { ReelsTopBar } from './reels-top-bar';

type ReelsPageProps = {
  tab: ReelsTab;
  preview: ReelsPreview;
  /** Opened from a copied link: start at this reel. */
  startReelId?: string;
  /**
   * Opened from a notification about a comment on `startReelId`: its comments open at this
   * comment. Nothing happens if the comment or the reel is gone.
   */
  focusCommentId?: string;
};

type Status = 'loading' | 'error' | 'ready';

/** How long "Try again" shows the loading state before the sample reels appear. */
const RETRY_MS = 300;
/** One wheel gesture moves one reel; events closer together than this belong to it. */
const WHEEL_GAP_MS = 300;
const COMMENTS_EXIT_MS = 150;

type VisibleReels = ReelsLoad & {
  reels: readonly FeedReel[];
  loadMoreNear: (index: number) => void;
};

/**
 * The reels the list shows, without hidden ones; the empty previews show none. With the API,
 * a copied link to a reel that isn't in this list puts that reel first.
 */
function useVisibleReels(
  tab: ReelsTab,
  preview: ReelsPreview,
  startReelId: string | undefined,
): VisibleReels {
  const notInterested = useFeedStore((state) => state.notInterested);
  const reported = useFeedStore((state) => state.reported);
  const muted = useFeedStore((state) => state.muted);
  const blocked = useFeedStore((state) => state.blocked);
  const list = useTabReels(tab);
  const isInList = list.reels.some((reel) => reel.id === startReelId);
  const needsLinked = isFeedLive() && !!startReelId && list.status === 'ready' && !isInList;
  const linkedQuery = useFeedPostQuery(startReelId ?? '', needsLinked);
  const linked = useFeedCache((state) => (startReelId ? state.reels[startReelId] : undefined));
  if (
    (tab === 'forYou' && preview === 'empty') ||
    (tab === 'partners' && preview === 'partnersEmpty')
  ) {
    return { ...list, reels: [] };
  }
  const all = needsLinked && linked ? [linked, ...list.reels] : list.reels;
  const status = needsLinked && linkedQuery.isPending ? 'loading' : list.status;
  return {
    ...list,
    status,
    reels: all.filter((reel) => isReelVisible(reel, { notInterested, reported, muted, blocked })),
  };
}

/**
 * The Reels page (design 20B · Feed, "3 · Reels page"): reels full screen on a dark
 * background with no app chrome. One reel at a time, snapping vertically; swipe, scroll, the
 * arrow keys or the up and down buttons move between them. "Reels" lists people preparing
 * for your exams, "Partners" your study partners. Comments open beside the reel on desktop;
 * on tablets and phones the reel shrinks to the top and the comments sheet fills the rest.
 * Like Instagram, the reel keeps playing through all of it: opening comments only changes the
 * size of the same video, and the keyboard never resizes the list (the comment fields ride on
 * top of the keyboard while the reel stays behind it). On tablets and desktops, clicking the
 * dark background around the reel closes Reels, like the X.
 */
export function ReelsPage({ tab, preview, startReelId, focusCommentId }: ReelsPageProps) {
  const t = useTranslations('Feed.Reels');
  const router = useRouter();
  const panelId = useId();
  const openOverlay = useFeedUi((state) => state.open);
  const visible = useVisibleReels(tab, preview, startReelId);
  const { reels } = visible;
  const [sampleStatus, setStatus] = useState<Status>(() =>
    preview === 'loading' ? 'loading' : preview === 'error' ? 'error' : 'ready',
  );
  // The sample's states follow ?preview=; the API's follow the request.
  const status: Status = isFeedLive() ? visible.status : sampleStatus;
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      reels.findIndex((reel) => reel.id === startReelId),
    ),
  );
  // With the API the list arrives after the first render: start at the linked reel then.
  const [hasPlacedStart, setHasPlacedStart] = useState(reels.length > 0);
  if (!hasPlacedStart && status === 'ready' && reels.length > 0) {
    setHasPlacedStart(true);
    setActiveIndex(
      Math.max(
        0,
        reels.findIndex((reel) => reel.id === startReelId),
      ),
    );
  }
  const [isPaused, setIsPaused] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(preview === 'noComments');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [optionsReel, setOptionsReel] = useState<FeedReel | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const comments = usePresence(isCommentsOpen, COMMENTS_EXIT_MS);
  // The reel stays where it is, behind the keyboard: the comments sheet floats in the part of
  // the screen the keyboard leaves visible, and the field under the reel rides on top of it.
  const keyboardArea = useVisibleArea(status === 'ready');
  const keyboardInset = useKeyboardInset(status === 'ready');
  const isSheetLayout = !useMediaQuery('(min-width: 1024px)');

  const index = clampIndex(activeIndex, reels.length);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  });
  const activeReel = reels[index] ?? null;
  const isReady = status === 'ready' && activeReel !== null;
  // A notification about a comment opens the linked reel's comments once it is showing.
  const isOnLinkedReel = !!startReelId && activeReel?.id === startReelId;
  const [hasOpenedLinkedComments, setHasOpenedLinkedComments] = useState(false);
  if (!hasOpenedLinkedComments && focusCommentId && isReady && isOnLinkedReel) {
    setHasOpenedLinkedComments(true);
    setIsCommentsOpen(true);
  }
  const hasNoSampleComments = preview === 'noComments';
  const { threads, total, load } = useReelComments(
    activeReel ?? EMPTY_REEL,
    hasNoSampleComments,
    comments.isMounted,
  );

  useEffect(() => {
    if (isFeedLive() || sampleStatus !== 'loading' || preview === 'loading') return undefined;
    const timer = window.setTimeout(() => setStatus('ready'), RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [sampleStatus, preview]);

  const retry = () => (isFeedLive() ? visible.retry() : setStatus('loading'));

  const close = () => router.push(FEED_ROUTES.feed);

  const hasCompactComments = isReady && comments.isMounted;
  // Phones and tablets: the reel on screen shrinks above the sheet (still playing) and the
  // list is held on it until the comments close.
  const isShrunk = hasCompactComments && isSheetLayout;

  const settle = (next: number) => {
    visible.loadMoreNear(next);
    if (next === index) return;
    setActiveIndex(next);
    setIsPaused(false);
    setReplyTarget(null);
  };

  const goTo = (next: number) => {
    const scroller = scrollerRef.current;
    const target = clampIndex(next, reels.length);
    // Phones and tablets keep the shrunk reel while comments are open.
    if (!scroller || target === index || isShrunk) return;
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({
      top: target * scroller.clientHeight,
      behavior: isReduced ? 'auto' : 'smooth',
    });
    settle(target);
  };
  const goToRef = useRef(goTo);
  useEffect(() => {
    goToRef.current = goTo;
  });

  // A copied link opens at its reel.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller && isReady) scroller.scrollTop = index * scroller.clientHeight;
    // Only when the list first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    let lastWheel = 0;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      const now = performance.now();
      const isSameGesture = now - lastWheel < WHEEL_GAP_MS;
      lastWheel = now;
      if (isSameGesture || Math.abs(event.deltaY) < 4) return;
      goToRef.current(activeIndexFrom(scroller) + (event.deltaY > 0 ? 1 : -1));
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [isReady]);

  // The list's height when it last settled. When it changes (comments opening, the keyboard
  // in a browser that resizes the page, turning the device) the reel on screen stays the
  // same: the browser's own scroll from the resize must not count as moving to another reel.
  const listHeight = useRef(0);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    listHeight.current = scroller.clientHeight;
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      if (scroller.clientHeight === listHeight.current) return;
      listHeight.current = scroller.clientHeight;
      scroller.scrollTop = indexRef.current * scroller.clientHeight;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [isReady]);

  const onListScroll = (scroller: HTMLElement) => {
    if (scroller.clientHeight !== listHeight.current) {
      listHeight.current = scroller.clientHeight;
      scroller.scrollTop = index * scroller.clientHeight;
      return;
    }
    // Held on the shrunk reel while comments are open.
    if (isShrunk) return;
    settle(activeIndexFrom(scroller));
  };

  const closeComments = () => {
    setIsCommentsOpen(false);
    setReplyTarget(null);
  };

  // Opening or closing the comments changes the list's size: the reel that was showing stays.
  const hadCompactComments = useRef(false);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      listHeight.current = scroller.clientHeight;
      scroller.scrollTop = index * scroller.clientHeight;
    }
    if (scroller && !hasCompactComments) {
      // The Comments button that opened them was hidden while they were open: focus it again.
      if (hadCompactComments.current) {
        const slide = scroller.querySelectorAll<HTMLElement>(':scope > section')[index];
        [...(slide?.querySelectorAll<HTMLElement>('button[aria-haspopup="dialog"]') ?? [])]
          .find((button) => button.offsetParent !== null)
          ?.focus({ preventScroll: true });
      }
    }
    hadCompactComments.current = hasCompactComments;
    // Only when comments open or close.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCompactComments]);

  const onKeyDown = (event: KeyboardEvent) => {
    const isControl = !!(event.target as HTMLElement).closest('button, a');
    if (event.key === 'Escape') {
      if (isCommentsOpen) closeComments();
      else close();
    } else if (!isReady) {
      return;
    } else if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      goTo(index + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      goTo(index - 1);
    } else if ((event.key === ' ' && !isControl) || event.key === 'k') {
      setIsPaused((value) => !value);
    } else {
      return;
    }
    event.preventDefault();
  };

  const onReply = (target: ReplyTarget) => {
    setReplyTarget(target);
    focusVisibleCommentInput();
  };

  return (
    <ReelsScreen
      label={t('screenLabel')}
      onKeyDown={onKeyDown}
      // Desktop: a soft light behind the reel.
      className="lg:bg-[radial-gradient(1029px_569px_at_50%_50%,#293040_0%,#191f2a_50%,#0a0d14_100%)]"
    >
      <div
        onClick={(event) => {
          if (isBackdropClick(event)) close();
        }}
        className="flex h-full flex-col"
      >
        <ReelsTopBar
          tab={tab}
          panelId={panelId}
          onClose={close}
          hasSound={isReady}
          className={cn(hasCompactComments && 'max-lg:hidden')}
        />
        <div
          className={cn(
            'relative flex min-h-0 flex-1 justify-center lg:gap-8',
            hasCompactComments && 'max-lg:flex-col',
          )}
        >
          <div
            id={panelId}
            role="tabpanel"
            aria-label={tab === 'forYou' ? t('forYou') : t('partners')}
            // Above the sheet, the reel or the dark around it closes the comments.
            onClick={
              isShrunk
                ? (event) => {
                    event.stopPropagation();
                    closeComments();
                  }
                : undefined
            }
            className={cn(
              'h-full w-full',
              // Phones and tablets: the space above the sheet. Desktop: the reel, a 24px gap
              // and the 48px actions.
              hasCompactComments &&
                'max-lg:h-auto max-lg:min-h-0 max-lg:flex-1 lg:w-[calc((100dvh-124px)*9/16+72px)] lg:flex-none',
            )}
          >
            {status === 'loading' ? (
              <StateFrame>
                <ReelsLoading />
              </StateFrame>
            ) : status === 'error' ? (
              <StateFrame>
                <ReelsMessage
                  isAlert
                  icon="alert"
                  title={t('errorTitle')}
                  body={t('errorBody')}
                  action={<ReelsStateButton onClick={retry}>{t('tryAgain')}</ReelsStateButton>}
                />
              </StateFrame>
            ) : activeReel === null ? (
              <StateFrame>
                {tab === 'forYou' ? (
                  <ReelsMessage
                    icon="video"
                    title={t('emptyTitle')}
                    body={t('emptyBody')}
                    action={
                      <ReelsStateButton
                        onClick={() => openOverlay({ kind: 'composer', mode: 'reel' })}
                      >
                        {t('createReel')}
                      </ReelsStateButton>
                    }
                  />
                ) : (
                  <ReelsMessage
                    icon="video"
                    title={t('partnersEmptyTitle')}
                    body={t('partnersEmptyBody')}
                  />
                )}
              </StateFrame>
            ) : (
              <div
                ref={scrollerRef}
                onScroll={(event) => onListScroll(event.currentTarget)}
                className={cn(
                  'scrollbar-none h-full snap-y snap-mandatory overflow-y-auto overscroll-contain',
                  isShrunk && 'overflow-hidden',
                )}
              >
                {reels.map((reel, position) => (
                  <ReelSlide
                    key={reel.id}
                    reel={reel}
                    index={position}
                    total={reels.length}
                    isActive={position === index}
                    isNear={Math.abs(position - index) <= 1}
                    isPaused={isPaused}
                    onTogglePause={isShrunk ? closeComments : () => setIsPaused((value) => !value)}
                    isPartner={tab === 'partners'}
                    hasNoSampleComments={hasNoSampleComments}
                    isCommentsOpen={comments.isMounted}
                    isShrunk={isShrunk}
                    onOpenComments={() => setIsCommentsOpen(true)}
                    onOpenOptions={() => setOptionsReel(reel)}
                  />
                ))}
              </div>
            )}
          </div>

          {hasCompactComments ? (
            <ReelCommentsPanel
              reel={activeReel}
              threads={threads}
              total={total}
              load={load}
              replyTarget={replyTarget}
              onReply={onReply}
              onCancelReply={() => setReplyTarget(null)}
              onClose={closeComments}
              isClosing={comments.isClosing}
              floatArea={keyboardArea}
              focusCommentId={isOnLinkedReel ? focusCommentId : null}
            />
          ) : null}

          {isReady && !comments.isMounted && reels.length > 1 ? (
            <div // Centred on the whole screen (this area starts under the 62px top bar).
              className="absolute top-[calc(50%-31px)] right-10 hidden -translate-y-1/2 flex-col gap-4 lg:flex"
            >
              <ScreenButton
                label={t('previous')}
                onClick={() => goTo(index - 1)}
                isDisabled={index === 0}
                className="size-[52px] bg-white/10 hover:bg-white/15"
              >
                <ShellIcon name="chev" size={24} className="rotate-180" />
              </ScreenButton>
              <ScreenButton
                label={t('next')}
                onClick={() => goTo(index + 1)}
                isDisabled={index === reels.length - 1}
                className="size-[52px] bg-white/10 hover:bg-white/15"
              >
                <ShellIcon name="chev" size={24} />
              </ScreenButton>
            </div>
          ) : null}
        </div>

        {isReady && !comments.isMounted ? (
          // Phones and tablets: the comment field under the reel (the sheet has its own).
          // With the keyboard open it rides on top of it; the reel stays put behind.
          <div
            {...VIEWER_CONTENT}
            data-testid="reel-comment-bar"
            style={
              keyboardInset > 0
                ? { transform: `translateY(-${keyboardInset}px)`, background: '#0b1120' }
                : undefined
            }
            className="relative z-30 shrink-0 border-t border-white/10 bg-[#0b1120] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] transition-transform duration-[180ms] ease-out motion-reduce:transition-none md:border-0 md:bg-transparent md:px-6 lg:hidden"
          >
            <ReelCommentInput
              key={activeReel.id}
              reel={activeReel}
              replyTarget={replyTarget}
              onPosted={() => setReplyTarget(null)}
              isOnDark
            />
          </div>
        ) : null}
      </div>
      <ReelOptions reel={optionsReel} onClose={() => setOptionsReel(null)} />
    </ReelsScreen>
  );
}

/** Which reel fills the list now (each is exactly one list-height tall). */
function activeIndexFrom(scroller: HTMLElement): number {
  return Math.round(scroller.scrollTop / Math.max(1, scroller.clientHeight));
}

/** Holds a state card where a reel would be: full screen on phones, a 9:16 card wider up. */
function StateFrame({ children }: { children: ReactNode }) {
  return (
    <div
      {...VIEWER_CONTENT}
      className="flex h-full w-full justify-center md:pt-2.5 md:pb-[84px] lg:pt-0 lg:pb-[62px]"
    >
      {children}
    </div>
  );
}

/** Stand-in while there is no reel, so the comments hook is always called the same way. */
const EMPTY_REEL: FeedReel = {
  id: '',
  authorId: '',
  poster: '',
  alt: '',
  caption: '',
  duration: '0:00',
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  comments: [],
  ago: '',
  isNew: false,
};
