'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { useVisibleArea } from '@/hooks/use-visual-viewport';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedReel } from '../../lib/types';
import { isBackdropClick } from '../backdrop-close';
import { FeedAvatar } from '../feed-avatar';
import { PartnerReelCard } from './partner-reel-card';
import { ON_DARK_FOCUS, ScreenButton } from './reel-controls';
import {
  firstUnseenIndex,
  isReelVisible,
  nextPosition,
  previousPosition,
  type PartnerPosition,
  type PartnerReelGroup,
} from './reel-data';
import { usePartnerGroups, type ReelsLoad } from './reel-live';
import { ReelPoster } from './reel-video';
import { ReelOptions } from './reel-options';
import { ReelsScreen } from './reels-screen';
import { ReelsLoading, ReelsMessage, ReelsStateButton } from './reels-states';

/** The phone hint ("Swipe left for Sarah Kelly") shows for this long. */
const HINT_MS = 4000;
/** A sideways swipe at least this long moves to the next or previous partner. */
const SWIPE_PX = 50;

/** The partners' reels you can watch now; the reel on screen stays even once hidden. */
function useGroups(currentId: string | null): ReelsLoad & {
  groups: readonly PartnerReelGroup[];
  all: readonly PartnerReelGroup[];
} {
  const notInterested = useFeedStore((state) => state.notInterested);
  const reported = useFeedStore((state) => state.reported);
  const muted = useFeedStore((state) => state.muted);
  const blocked = useFeedStore((state) => state.blocked);
  const hiding = { notInterested, reported, muted, blocked };
  const source = usePartnerGroups();
  const groups = source.groups
    .map((group) => ({
      ...group,
      reels: group.reels.filter((reel) => reel.id === currentId || isReelVisible(reel, hiding)),
    }))
    .filter((group) => group.reels.length > 0);
  return { ...source, groups, all: source.groups };
}

/** Where a person's reels start: their first one you haven't watched. */
function startOf(
  groups: readonly PartnerReelGroup[],
  personId: string,
  seen: Readonly<Record<string, true>>,
): string | null {
  const start = groups.find((group) => group.person.id === personId);
  return start ? (start.reels[firstUnseenIndex(start.reels, seen)]?.id ?? null) : null;
}

function locate(
  groups: readonly PartnerReelGroup[],
  reelId: string | null,
): PartnerPosition | null {
  for (let group = 0; group < groups.length; group += 1) {
    const reel = groups[group]?.reels.findIndex((entry) => entry.id === reelId) ?? -1;
    if (reel >= 0) return { group, reel };
  }
  return null;
}

/**
 * Partner reels (design 20B · Feed, "2 · Partner reels"), opened from the pictures at the
 * top of the Feed: one partner at a time, starting at their first reel you have not seen,
 * each reel marked as seen once it shows. Reels play on by themselves; Next on the last
 * partner goes back to the Feed. Desktop shows the previous and next partner beside the
 * reel; phones swipe sideways between partners.
 */
export function PartnerReelsViewer({ personId }: { personId: string }) {
  const t = useTranslations('Feed.PartnerReels');
  const tReels = useTranslations('Feed.Reels');
  const router = useRouter();
  const seen = useFeedStore((state) => state.seenReels);
  const markReelSeen = useFeedStore((state) => state.markReelSeen);
  const isOverlayOpen = useFeedUi((state) => state.overlay !== null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const { groups, all, status, retry } = useGroups(currentId);
  // The sample is there at once; the API's reels arrive after the first render.
  const [hasStarted, setHasStarted] = useState(false);
  if (!hasStarted && status === 'ready') {
    setHasStarted(true);
    setCurrentId(startOf(all, personId, seen));
  }
  const position = locate(groups, currentId);
  const currentReel = position ? groups[position.group]?.reels[position.reel] : undefined;
  const [isPaused, setIsPaused] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [optionsReel, setOptionsReel] = useState<FeedReel | null>(null);
  const [isHintOn, setIsHintOn] = useState(true);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  // Typing a reply: the reel stays put behind the keyboard and only the reply bar rides on it.
  const keyboardArea = useVisibleArea(isReplying);

  // A still counts as watched once it shows; a video once it starts playing (the card).
  const isStill = !currentReel?.src;
  useEffect(() => {
    if (currentId && isStill) markReelSeen(currentId);
  }, [currentId, isStill, markReelSeen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsHintOn(false), HINT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const close = () => router.push(FEED_ROUTES.feed);

  if (status === 'error') {
    return (
      <ReelsScreen label={t('title')} onKeyDown={(event) => event.key === 'Escape' && close()}>
        <div className="flex h-full items-center justify-center md:py-10">
          <ReelsMessage
            isAlert
            icon="alert"
            title={tReels('errorTitle')}
            body={tReels('errorBody')}
            action={<ReelsStateButton onClick={retry}>{tReels('tryAgain')}</ReelsStateButton>}
          />
        </div>
      </ReelsScreen>
    );
  }

  if (!hasStarted || status === 'loading') {
    return (
      <ReelsScreen label={t('title')} onKeyDown={(event) => event.key === 'Escape' && close()}>
        <div className="flex h-full items-center justify-center md:py-10">
          <ReelsLoading />
        </div>
      </ReelsScreen>
    );
  }

  if (!position) {
    return (
      <ReelsScreen label={t('title')} onKeyDown={(event) => event.key === 'Escape' && close()}>
        <div className="flex h-full items-center justify-center md:py-10">
          <ReelsMessage
            icon="video"
            title={t('notFoundTitle')}
            body={t('notFoundBody')}
            action={<ReelsStateButton onClick={close}>{t('backToFeed')}</ReelsStateButton>}
          />
        </div>
      </ReelsScreen>
    );
  }

  const group = groups[position.group] ?? groups[0];
  if (!group) return null;
  const previousGroup = groups[position.group - 1];
  const nextGroup = groups[position.group + 1];

  const show = (next: PartnerPosition | null) => {
    if (!next) return;
    const reel = groups[next.group]?.reels[next.reel];
    if (!reel) return;
    setCurrentId(reel.id);
    setIsPaused(false);
    setIsReplying(false);
    setIsHintOn(false);
  };
  const goNext = () => {
    const next = nextPosition(groups, position, seen);
    if (next) show(next);
    else close();
  };
  const goPrevious = () => show(previousPosition(groups, position));
  const goToGroup = (index: number) => {
    const target = groups[index];
    if (target) show({ group: index, reel: firstUnseenIndex(target.reels, seen) });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const isControl = !!(event.target as HTMLElement).closest('button, a');
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowRight') goNext();
    else if (event.key === 'ArrowLeft') goPrevious();
    else if ((event.key === ' ' && !isControl) || event.key === 'k') setIsPaused((value) => !value);
    else return;
    event.preventDefault();
  };

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
    if (dx < 0) {
      if (nextGroup) goToGroup(position.group + 1);
      else close();
    } else if (previousGroup) {
      goToGroup(position.group - 1);
    }
  };

  const isAtStart = position.group === 0 && position.reel === 0;
  const arrow =
    'hidden size-8 shrink-0 bg-white/90 text-[#0f172a] shadow-elevation-md hover:bg-white md:grid';

  return (
    <ReelsScreen label={t('title')} onKeyDown={onKeyDown}>
      {/* Taps pass through the bar to the reel's own controls under it (⋯, pause, sound on phones). */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-16 items-center px-6 md:h-20">
        <h1 className="sr-only md:not-sr-only md:text-body-md md:font-semibold md:text-white">
          {t('title')}
        </h1>
        <ScreenButton
          label={t('close')}
          onClick={close}
          className="pointer-events-auto ml-auto hidden size-10 bg-white/10 hover:bg-white/15 md:grid"
        >
          <ShellIcon name="x" size={20} />
        </ScreenButton>
      </header>
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        // Tablet and desktop: clicking the dark space around the reel closes, like the X.
        onClick={(event) => {
          if (isBackdropClick(event)) close();
        }}
        style={keyboardArea ? { transform: `translateY(${keyboardArea.top}px)` } : undefined}
        className="flex h-full items-center justify-center gap-4 md:px-6 md:py-[100px] lg:gap-6 lg:py-10"
      >
        <PreviewCard group={previousGroup} onOpen={() => goToGroup(position.group - 1)} />
        <ScreenButton
          label={t('previous')}
          onClick={goPrevious}
          isDisabled={isAtStart}
          className={arrow}
        >
          <ShellIcon name="chev-left" size={18} />
        </ScreenButton>
        <PartnerReelCard
          key={currentId}
          group={group}
          reelIndex={position.reel}
          isPaused={isPaused}
          isHeld={optionsReel !== null || isOverlayOpen}
          isReplying={isReplying}
          onTogglePause={() => setIsPaused((value) => !value)}
          onPrevious={goPrevious}
          onNext={goNext}
          onClose={close}
          onOptions={setOptionsReel}
          onReplyFocusChange={setIsReplying}
          onStarted={() => markReelSeen(group.reels[position.reel]?.id ?? '')}
          keyboardArea={keyboardArea}
          hintName={isHintOn && nextGroup ? nextGroup.person.name : null}
          className="h-full w-full md:aspect-[9/16] md:w-auto md:max-w-[calc(100vw-128px)]"
        />
        <ScreenButton label={t('next')} onClick={goNext} className={arrow}>
          <ShellIcon name="chev-right" size={18} />
        </ScreenButton>
        <PreviewCard group={nextGroup} onOpen={() => goToGroup(position.group + 1)} />
      </div>
      <ReelOptions reel={optionsReel} onClose={() => setOptionsReel(null)} />
    </ReelsScreen>
  );
}

/**
 * The previous or next partner beside the reel on desktop: their reel dimmed, with their
 * avatar, name and time ("Your reel" for yours). An empty space keeps the reel centred.
 */
function PreviewCard({
  group,
  onOpen,
}: {
  group: PartnerReelGroup | undefined;
  onOpen: () => void;
}) {
  const t = useTranslations('Feed.PartnerReels');
  const box = 'hidden aspect-[9/16] w-52 shrink-0 lg:block';
  if (!group) return <span aria-hidden className={box} />;
  const reel = group.reels[0];
  const isOwn = group.person.id === ME_ID;
  if (!reel) return <span aria-hidden className={box} />;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={isOwn ? t('watchYours') : t('watch', { name: group.person.name })}
      className={cn(
        box,
        'group/preview relative cursor-pointer overflow-hidden rounded-xl transition-transform duration-200 ease-out hover:scale-[1.02] active:scale-[0.98]',
        ON_DARK_FOCUS,
      )}
    >
      <ReelPoster src={reel.poster} alt="" sizes="208px" className="object-cover" />
      <span className="absolute inset-0 bg-[#0b1120]/55 transition-colors duration-200 ease-out group-hover/preview:bg-[#0b1120]/40" />
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center">
        <FeedAvatar person={group.person} size={40} className="mb-1 ring-2 ring-white" />
        <span className="text-body-sm font-medium text-white">
          {isOwn ? t('yourReel') : group.person.name}
        </span>
        <span className="text-caption text-white/70">{reel.ago}</span>
      </span>
    </button>
  );
}
