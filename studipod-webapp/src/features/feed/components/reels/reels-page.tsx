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
import { useKeyboardLayout } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import type { FeedReel } from '../../lib/types';
import { isBackdropClick, VIEWER_CONTENT } from '../backdrop-close';
import { focusVisibleCommentInput, ReelCommentInput, type ReplyTarget } from './reel-comment-input';
import { ReelCommentsPanel } from './reel-comments-panel';
import { ReelCommentsPreview } from './reel-comments-preview';
import { ScreenButton } from './reel-controls';
import {
  clampIndex,
  isReelVisible,
  reelsForTab,
  type ReelsPreview,
  type ReelsTab,
} from './reel-data';
import { usePresence, useReelComments } from './reel-hooks';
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
};

type Status = 'loading' | 'error' | 'ready';

/** How long "Try again" shows the loading state before the sample reels appear. */
const RETRY_MS = 900;
/** One wheel gesture moves one reel; events closer together than this belong to it. */
const WHEEL_GAP_MS = 420;
const COMMENTS_EXIT_MS = 200;

/** The reels the list shows, without hidden ones; the empty previews show none. */
function useVisibleReels(tab: ReelsTab, preview: ReelsPreview): readonly FeedReel[] {
  const notInterested = useFeedStore((state) => state.notInterested);
  const reported = useFeedStore((state) => state.reported);
  const muted = useFeedStore((state) => state.muted);
  const blocked = useFeedStore((state) => state.blocked);
  if (
    (tab === 'forYou' && preview === 'empty') ||
    (tab === 'partners' && preview === 'partnersEmpty')
  ) {
    return [];
  }
  return reelsForTab(tab).filter((reel) =>
    isReelVisible(reel, { notInterested, reported, muted, blocked }),
  );
}

/**
 * The Reels page (design 20B · Feed, "3 · Reels page"): reels full screen on a dark
 * background with no app chrome. One reel at a time, snapping vertically; swipe, scroll, the
 * arrow keys or the up and down buttons move between them. "Reels" lists people preparing
 * for your exams, "Partners" your study partners. Comments open beside the reel on desktop;
 * on tablets and phones the reel shrinks to the top and the comments sheet fills the rest,
 * staying above the keyboard. On tablets and desktops, clicking the dark background around
 * the reel closes Reels, like the X.
 */
export function ReelsPage({ tab, preview, startReelId }: ReelsPageProps) {
  const t = useTranslations('Feed.Reels');
  const router = useRouter();
  const panelId = useId();
  const openOverlay = useFeedUi((state) => state.open);
  const reels = useVisibleReels(tab, preview);
  const [status, setStatus] = useState<Status>(() =>
    preview === 'loading' ? 'loading' : preview === 'error' ? 'error' : 'ready',
  );
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      reels.findIndex((reel) => reel.id === startReelId),
    ),
  );
  const [isPaused, setIsPaused] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(preview === 'noComments');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [optionsReel, setOptionsReel] = useState<FeedReel | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const comments = usePresence(isCommentsOpen, COMMENTS_EXIT_MS);
  // Upright, the page fits what the keyboard leaves visible; in landscape the reel stays
  // behind the keyboard and the comments float above it.
  const keyboard = useKeyboardLayout(status === 'ready');

  const index = clampIndex(activeIndex, reels.length);
  const activeReel = reels[index] ?? null;
  const isReady = status === 'ready' && activeReel !== null;
  const hasNoSampleComments = preview === 'noComments';
  const { threads, total } = useReelComments(activeReel ?? EMPTY_REEL, hasNoSampleComments);

  useEffect(() => {
    if (status !== 'loading' || preview === 'loading') return undefined;
    const timer = window.setTimeout(() => setStatus('ready'), RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [status, preview]);

  const close = () => router.push(FEED_ROUTES.feed);

  const settle = (next: number) => {
    if (next === index) return;
    setActiveIndex(next);
    setIsPaused(false);
    setReplyTarget(null);
  };

  const goTo = (next: number) => {
    const scroller = scrollerRef.current;
    const target = clampIndex(next, reels.length);
    if (!scroller || target === index) return;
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

  const closeComments = () => {
    setIsCommentsOpen(false);
    setReplyTarget(null);
  };

  // Phones and tablets hide the list while comments are open; back at full size it returns
  // to the reel that was showing.
  const hasCompactComments = isReady && comments.isMounted;
  const hadCompactComments = useRef(false);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller && !hasCompactComments) {
      scroller.scrollTop = index * scroller.clientHeight;
      // The Comments button that opened them was hidden with the list: give focus back to it.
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
        style={keyboard.shrinkStyle}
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
            className={cn(
              'h-full w-full',
              // The reel, a 24px gap and the 48px actions.
              hasCompactComments &&
                'max-lg:hidden lg:w-[calc((100dvh-124px)*9/16+72px)] lg:flex-none',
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
                  action={
                    <ReelsStateButton onClick={() => setStatus('loading')}>
                      {t('tryAgain')}
                    </ReelsStateButton>
                  }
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
                onScroll={(event) => settle(activeIndexFrom(event.currentTarget))}
                className="scrollbar-none h-full snap-y snap-mandatory overflow-y-auto overscroll-contain"
              >
                {reels.map((reel, position) => (
                  <ReelSlide
                    key={reel.id}
                    reel={reel}
                    index={position}
                    total={reels.length}
                    isActive={position === index}
                    isPaused={isPaused}
                    onTogglePause={() => setIsPaused((value) => !value)}
                    isPartner={tab === 'partners'}
                    hasNoSampleComments={hasNoSampleComments}
                    isCommentsOpen={comments.isMounted}
                    onOpenComments={() => setIsCommentsOpen(true)}
                    onOpenOptions={() => setOptionsReel(reel)}
                  />
                ))}
              </div>
            )}
          </div>

          {hasCompactComments ? (
            <>
              <ReelCommentsPreview
                reel={activeReel}
                onClose={closeComments}
                isClosing={comments.isClosing}
              />
              <ReelCommentsPanel
                reel={activeReel}
                threads={threads}
                total={total}
                replyTarget={replyTarget}
                onReply={onReply}
                onCancelReply={() => setReplyTarget(null)}
                onClose={closeComments}
                isClosing={comments.isClosing}
                floatArea={keyboard.floatArea}
              />
            </>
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
          <div
            {...VIEWER_CONTENT}
            className="relative z-30 shrink-0 border-t border-white/10 bg-[#0b1120] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:border-0 md:bg-transparent md:px-6 lg:hidden"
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
