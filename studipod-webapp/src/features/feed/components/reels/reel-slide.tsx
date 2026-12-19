'use client';

import { useCommentsPrefetch, useSharePrefetch } from '../../hooks/use-feed-prefetch';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { cn } from '@/lib/utilities/cn';

import { likeState, useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { feedPerson } from '../../lib/sample-feed';
import type { FeedReel } from '../../lib/types';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ReelCaption } from './reel-caption';
import { PlayGlyph, RailButton, RailLike, SoundButton } from './reel-controls';
import { durationMs } from './reel-data';
import { useReelComments, useReelProgress } from './reel-hooks';
import { ReelMedia, ReelPoster, useReelVideo } from './reel-video';

type ReelSlideProps = {
  reel: FeedReel;
  index: number;
  total: number;
  isActive: boolean;
  /** Next to the reel on screen: its video starts loading so it plays at once. */
  isNear?: boolean;
  isPaused: boolean;
  onTogglePause: () => void;
  isPartner: boolean;
  /** "No comments yet" preview: the sample comments are left out. */
  hasNoSampleComments: boolean;
  isCommentsOpen: boolean;
  /**
   * Phones and tablets with comments open: the reel shrinks to a 9:16 card above the sheet
   * and keeps playing; tapping it (`onTogglePause`) closes the comments.
   */
  isShrunk?: boolean;
  onOpenComments: () => void;
  onOpenOptions: () => void;
};

/**
 * One reel on the Reels page (design "Reels"). Phones: the still fills the screen,
 * with the actions down the right over it. Tablet and desktop: a 9:16 card with rounded
 * corners and the actions beside it. Tapping the reel pauses it (a big play button shows);
 * the line at the top shows how far it has played. With comments open on phones and tablets
 * the same slide shrinks above the sheet, so its video never stops or starts again.
 */
export function ReelSlide({
  reel,
  index,
  total,
  isActive,
  isNear = isActive,
  isPaused,
  onTogglePause,
  isPartner,
  hasNoSampleComments,
  isCommentsOpen,
  isShrunk = false,
  onOpenComments,
  onOpenOptions,
}: ReelSlideProps) {
  const t = useTranslations('Feed.Reels');
  const tComments = useTranslations('Feed.ReelComments');
  const author = feedPerson(reel.authorId);
  const barRef = useRef<HTMLSpanElement>(null);
  const markReelSeen = useFeedStore((state) => state.markReelSeen);
  // Reels loop, like a video set to repeat. Only reels near the screen load their video.
  const video = useReelVideo(reel, isNear);
  const playback = {
    isActive,
    isPlaying: !isPaused,
    isLooping: true,
    barRef,
    onEnd: () => undefined,
    onStarted: () => markReelSeen(reel.id),
  };
  // Sample reels (and a video that won't load) are stills: the clock moves the line.
  useReelProgress(barRef, {
    durationMs: durationMs(reel.duration),
    isActive: isActive && !video.usesVideo,
    isPlaying: !isPaused,
    onEnd: () => undefined,
  });

  return (
    <section
      aria-label={`${t('reelOf', { index: index + 1, total })}, ${t('reelBy', { name: author.name })}`}
      aria-hidden={!isActive || undefined}
      inert={!isActive}
      className={cn(
        'relative flex h-full snap-start snap-always justify-center',
        isShrunk
          ? 'items-center px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3'
          : 'md:items-center md:pt-2.5 md:pb-[22px] lg:pt-0 lg:pb-[62px]',
      )}
    >
      <div
        className={cn(
          'relative flex h-full justify-center',
          isShrunk ? 'w-auto max-w-full' : 'w-full items-end md:w-auto md:gap-5 lg:gap-6',
        )}
      >
        {/* Desktop: balances the actions so the reel sits in the middle (tablets centre both). */}
        <span
          aria-hidden
          className={cn('hidden w-12 shrink-0 lg:block', isCommentsOpen && 'lg:hidden')}
        />
        <div
          {...VIEWER_CONTENT}
          className={cn(
            'relative h-full overflow-hidden bg-[#1e293b]',
            isShrunk
              ? 'aspect-[9/16] w-auto max-w-full animate-in rounded-2xl ease-out animation-duration-200 zoom-in-110'
              : 'w-full md:aspect-[9/16] md:w-auto md:max-w-[calc(100vw-160px)] md:rounded-2xl',
          )}
        >
          <ReelMedia
            reel={reel}
            video={video}
            playback={playback}
            sizes="(min-width: 768px) 600px, 100vw"
            priority={index === 0}
          />
          <button
            type="button"
            aria-label={isShrunk ? tComments('backToReel') : isPaused ? t('play') : t('pause')}
            aria-pressed={isShrunk ? undefined : isPaused}
            onClick={onTogglePause}
            className="absolute inset-0 cursor-pointer focus-visible:shadow-[inset_0_0_0_3px_rgb(255_255_255/0.7)] focus-visible:outline-none"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent"
          />
          {isShrunk ? null : (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
            />
          )}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-x-3 h-0.5 overflow-hidden rounded-full bg-white/30',
              isShrunk ? 'top-2.5' : 'top-[62px] md:top-2.5',
            )}
          >
            <span
              ref={barRef}
              className="block h-full origin-left scale-x-0 rounded-full bg-white"
            />
          </span>
          {isPaused ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 grid animate-fade-in place-items-center bg-black/30"
            >
              <span className="grid size-16 animate-pop place-items-center rounded-full bg-black/60">
                <PlayGlyph size="lg" />
              </span>
            </span>
          ) : null}
          {isShrunk ? (
            <SoundButton className="absolute right-3 bottom-3 size-10" />
          ) : (
            <>
              <SoundButton className="absolute top-6 right-3 hidden md:grid" />
              <ReelCaption
                reel={reel}
                isPartner={isPartner}
                className="absolute inset-x-0 bottom-0 pr-[72px] pb-4 pl-4 md:pr-4"
              />
              <ReelRail
                reel={reel}
                hasNoSampleComments={hasNoSampleComments}
                onOpenComments={onOpenComments}
                onOpenOptions={onOpenOptions}
                className="absolute right-4 bottom-[22px] md:hidden"
              />
            </>
          )}
        </div>
        {isShrunk ? null : (
          <ReelRail
            reel={reel}
            hasNoSampleComments={hasNoSampleComments}
            onOpenComments={onOpenComments}
            onOpenOptions={onOpenOptions}
            hasThumbnail={!isPartner}
            className="hidden w-11 shrink-0 md:flex lg:w-12"
          />
        )}
      </div>
    </section>
  );
}

type ReelRailProps = {
  reel: FeedReel;
  hasNoSampleComments: boolean;
  onOpenComments: () => void;
  onOpenOptions: () => void;
  /** The reel's small cover at the bottom (Reels list, tablet and desktop). */
  hasThumbnail?: boolean;
  className?: string;
};

/** Like, Comments, Send, Save and ⋯ (design "Reel/Like", "Reel/Save"), stacked. */
function ReelRail({
  reel,
  hasNoSampleComments,
  onOpenComments,
  onOpenOptions,
  hasThumbnail,
  className,
}: ReelRailProps) {
  const t = useTranslations('Feed.Reels');
  const likes = useFeedStore((state) => state.likes);
  const toggleLike = useFeedStore((state) => state.toggleLike);
  const isSaved = useFeedStore((state) => !!state.saved[reel.id]);
  const toggleSave = useFeedStore((state) => state.toggleSave);
  const open = useFeedUi((state) => state.open);
  const commentsIntent = useCommentsPrefetch(reel.id);
  const shareIntent = useSharePrefetch();
  const { isLiked, count } = likeState(likes, reel.id, reel.likeCount, reel.isLikedByYou ?? false);
  const { total } = useReelComments(reel, hasNoSampleComments);
  const author = feedPerson(reel.authorId);

  return (
    <div {...VIEWER_CONTENT} className={cn('flex-col items-center gap-[18px] lg:gap-5', className)}>
      <RailLike isLiked={isLiked} count={count} onToggle={() => toggleLike(reel.id, isLiked)} />
      <RailButton
        icon="comment"
        count={total}
        label={t('comments', { count: total })}
        hasPopup="dialog"
        onClick={onOpenComments}
        intent={commentsIntent}
      />
      <RailButton
        icon="send"
        count={reel.shareCount}
        label={t('send', { count: reel.shareCount })}
        hasPopup="dialog"
        onClick={() => open({ kind: 'share', target: { type: 'reel', id: reel.id } })}
        intent={shareIntent}
      />
      <RailButton
        icon={isSaved ? 'bookmark-filled' : 'bookmark'}
        label={isSaved ? t('unsave') : t('save')}
        isPressed={isSaved}
        onClick={() => toggleSave(reel.id)}
      />
      <RailButton
        icon="more"
        label={t('options', { name: author.name })}
        hasPopup="dialog"
        onClick={onOpenOptions}
      />
      {hasThumbnail ? (
        <span
          aria-hidden
          className="relative hidden size-8 overflow-hidden rounded-lg border-2 border-white/80 lg:block"
        >
          <ReelPoster src={reel.poster} alt="" sizes="32px" className="object-cover" />
        </span>
      ) : null}
    </div>
  );
}
