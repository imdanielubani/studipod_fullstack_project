'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { Posted } from '../../lib/expiry';
import { useFeedStore } from '../../lib/feed-store';
import type { AspectRatio, FeedMedia } from '../../lib/types';
import { TimeLeftLabel } from '../posted-time';
import { useDragSwipe } from './use-drag-swipe';
import { useVideoTime } from './video-time';

export const ASPECT_CLASS: Readonly<Record<AspectRatio, string>> = {
  '1:1': 'aspect-square',
  '4:5': 'aspect-[4/5]',
  '16:9': 'aspect-video',
};

const ROUND_CONTROL =
  'grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white transition-[background-color,transform] duration-150 ease-out hover:bg-black/75 focus-visible:shadow-focus focus-visible:outline-none active:scale-95';

/** Pause glyph from "Feed/Play pause button": two rounded bars. */
function PauseGlyph() {
  return (
    <span aria-hidden className="relative block size-4">
      <span className="absolute top-[1.5px] left-[2px] h-[13px] w-1 rounded-[1.5px] bg-white" />
      <span className="absolute top-[1.5px] left-[9px] h-[13px] w-1 rounded-[1.5px] bg-white" />
    </span>
  );
}

function PlayGlyph() {
  return (
    <span
      aria-hidden
      className="ml-0.5 block size-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-white"
    />
  );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia?.(REDUCED_MOTION);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** Whether the device asks for less motion (false on the server). */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia?.(REDUCED_MOTION).matches ?? false,
    () => false,
  );
}

/**
 * Files from the server come as short-lived signed links on the storage host, which the
 * image optimiser does not know; they load as they are. Sample pictures stay optimised.
 */
export function isRemoteMedia(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

/** A still or photo, or a plain panel when the server has none yet. */
function MediaStill({
  src,
  alt,
  sizes,
  isPriority,
}: {
  src: string;
  alt: string;
  sizes: string;
  isPriority?: boolean;
}) {
  if (!src) return <span role="img" aria-label={alt} className="absolute inset-0 bg-[#0f172a]" />;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={isPriority}
      unoptimized={isRemoteMedia(src)}
      draggable={false}
      className="object-cover"
    />
  );
}

/**
 * Plays or pauses the real video as the button says, muted as the Feed's sound choice says,
 * and only while it is on screen (it pauses when you scroll past it).
 */
function usePlayback(isPlaying: boolean, isMuted: boolean) {
  const ref = useRef<HTMLVideoElement>(null);
  const [isOnScreen, setIsOnScreen] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsOnScreen(!!entry?.isIntersecting && entry.intersectionRatio >= 0.5),
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = isMuted;
    if (isPlaying && isOnScreen) {
      // Browsers may refuse to start (data saver, sound rules): the still stays.
      void video.play()?.catch(() => undefined);
    } else {
      video.pause();
    }
  }, [isPlaying, isMuted, isOnScreen]);

  return ref;
}

type VideoProps = {
  media: Extract<FeedMedia, { kind: 'video' }>;
  sizes: string;
  isPriority?: boolean;
  /** Opens the post viewer when the video itself is clicked (not its controls). */
  onOpen?: () => void;
  openLabel?: string;
  /** In the Feed: when it was posted, for the "22h left" beside the Reel badge. */
  leavesFeed?: Posted;
};

/**
 * A feed video (design "Feed/Video playback"): its still fills the frame with the Reel badge
 * top left, pause or play and the length bottom left, and sound bottom right. Videos play
 * muted; one sound choice applies to every video in the Feed.
 */
export function FeedVideo({ media, sizes, isPriority, onOpen, openLabel, leavesFeed }: VideoProps) {
  const t = useTranslations('Feed.PostCard');
  // People who ask for less motion start real videos still; Play starts them.
  const isReduced = usePrefersReducedMotion();
  const [choice, setChoice] = useState<boolean | null>(null);
  const isPlaying = choice ?? !(media.src && isReduced);
  const isMuted = useFeedStore((state) => state.isMuted);
  const setMuted = useFeedStore((state) => state.setMuted);
  const videoRef = usePlayback(isPlaying, isMuted);
  const time = useVideoTime(videoRef, media);

  return (
    <div className="absolute inset-0 bg-[#0f172a]">
      {media.src ? (
        <video
          ref={videoRef}
          src={media.src}
          poster={media.poster || undefined}
          aria-label={media.alt}
          muted
          playsInline
          loop
          preload="metadata"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <MediaStill src={media.poster} alt={media.alt} sizes={sizes} isPriority={isPriority} />
      )}
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={openLabel}
          className="absolute inset-0 cursor-pointer focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.6)] focus-visible:outline-none"
        />
      ) : null}
      {media.isReel ? (
        <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 rounded-xl bg-black/55 px-2 py-1 text-caption font-medium text-white">
          <ShellIcon name="video" size={14} />
          {t('reel')}
          {leavesFeed ? (
            <TimeLeftLabel item={leavesFeed} className="before:mx-0.5 before:content-['·']" />
          ) : null}
        </span>
      ) : null}
      <div className="absolute bottom-3 left-3 flex items-center gap-2">
        <button
          type="button"
          aria-label={isPlaying ? t('pause') : t('play')}
          aria-pressed={!isPlaying}
          onClick={(event) => {
            event.stopPropagation();
            setChoice(!isPlaying);
          }}
          className={ROUND_CONTROL}
        >
          {isPlaying ? <PauseGlyph /> : <PlayGlyph />}
        </button>
        <span
          data-testid="video-time"
          className="rounded-md bg-[#050a17]/60 px-2 py-1 text-caption font-medium text-white tabular-nums"
        >
          {time}
        </span>
      </div>
      <button
        type="button"
        aria-label={isMuted ? t('unmute') : t('mute')}
        aria-pressed={!isMuted}
        onClick={(event) => {
          event.stopPropagation();
          setMuted(!isMuted);
        }}
        className={cn(ROUND_CONTROL, 'absolute right-3 bottom-3')}
      >
        <ShellIcon name={isMuted ? 'volume-off' : 'volume'} size={16} />
      </button>
    </div>
  );
}

type PostMediaProps = {
  media: readonly FeedMedia[];
  aspect: AspectRatio;
  /** Opens the post viewer; without it the photos are not a link (inside the viewer). */
  onOpen?: () => void;
  /** Image `sizes`, for the column the media sits in. */
  sizes?: string;
  isPriority?: boolean;
  className?: string;
  /** In the Feed: when it was posted, so a reel says how long it has left there. */
  leavesFeed?: Posted;
};

/**
 * A post's photos and videos (design "Feed/Photo"): one at the post's size (1:1, 4:5 or
 * 16:9). With several, they swipe sideways with a "1 / 3" pager top right, dots at the
 * bottom and, on wide screens, arrows that appear on hover. Arrow keys move between them.
 */
export function PostMedia({
  media,
  aspect,
  onOpen,
  sizes = '(min-width: 768px) 640px, 100vw',
  isPriority,
  className,
  leavesFeed,
}: PostMediaProps) {
  const t = useTranslations('Feed.PostCard');
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const total = media.length;

  const goTo = (next: number) => {
    const track = trackRef.current;
    const clamped = Math.max(0, Math.min(total - 1, next));
    track?.scrollTo({ left: clamped * track.clientWidth, behavior: 'smooth' });
    setIndex(clamped);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (total < 2) return;
    if (event.key === 'ArrowRight') goTo(index + 1);
    else if (event.key === 'ArrowLeft') goTo(index - 1);
    else return;
    event.preventDefault();
  };

  const dragSwipe = useDragSwipe(trackRef, index, total, goTo);

  // A text post: its words show instead, so there is no empty box.
  if (total === 0) return null;

  return (
    <div
      role={total > 1 ? 'region' : undefined}
      aria-roledescription={total > 1 ? 'carousel' : undefined}
      aria-label={total > 1 ? t('photoOf', { index: index + 1, total }) : undefined}
      onKeyDown={onKeyDown}
      className={cn(
        'group/media relative w-full overflow-hidden bg-subtle',
        ASPECT_CLASS[aspect],
        className,
      )}
    >
      <div
        ref={trackRef}
        {...dragSwipe}
        onScroll={(event) => {
          const track = event.currentTarget;
          const next = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
          if (next !== index) setIndex(next);
        }}
        className={cn(
          'scrollbar-none flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain',
          total > 1 && 'select-none',
        )}
      >
        {media.map((item, position) => (
          <div
            key={item.id}
            aria-roledescription={total > 1 ? 'slide' : undefined}
            aria-label={total > 1 ? t('photoOf', { index: position + 1, total }) : undefined}
            className="relative size-full shrink-0 snap-center"
          >
            {item.kind === 'photo' ? (
              <MediaStill
                src={item.src}
                alt={item.alt}
                sizes={sizes}
                isPriority={isPriority && position === 0}
              />
            ) : (
              <FeedVideo
                media={item}
                sizes={sizes}
                isPriority={isPriority && position === 0}
                onOpen={onOpen}
                openLabel={t('openPhoto')}
                leavesFeed={leavesFeed}
              />
            )}
            {onOpen && item.kind === 'photo' ? (
              <button
                type="button"
                onClick={onOpen}
                aria-label={t('openPhoto')}
                className="absolute inset-0 cursor-pointer focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.6)] focus-visible:outline-none"
              />
            ) : null}
          </div>
        ))}
      </div>

      {total > 1 ? (
        <>
          <span className="pointer-events-none absolute top-3 right-2.5 rounded-full bg-[#1e293b] px-2 py-0.5 text-caption font-medium text-white tabular-nums">
            {t('pager', { index: index + 1, total })}
          </span>
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5"
          >
            {media.map((item, position) => (
              <span
                key={item.id}
                className={cn(
                  'size-1.5 rounded-full bg-white shadow-[0_0_2px_rgb(0_0_0/0.4)] transition-opacity duration-200 ease-out',
                  position === index ? 'opacity-100' : 'opacity-50',
                )}
              />
            ))}
          </span>
          {index > 0 ? (
            <button
              type="button"
              aria-label={t('previousPhoto')}
              onClick={() => goTo(index - 1)}
              className="absolute top-1/2 left-3 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-fg opacity-0 shadow-elevation-md transition-opacity duration-150 ease-out group-hover/media:opacity-100 focus-visible:opacity-100 focus-visible:shadow-focus focus-visible:outline-none md:grid"
            >
              <ShellIcon name="chev-left" size={18} />
            </button>
          ) : null}
          {index < total - 1 ? (
            <button
              type="button"
              aria-label={t('nextPhoto')}
              onClick={() => goTo(index + 1)}
              className="absolute top-1/2 right-3 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-fg opacity-0 shadow-elevation-md transition-opacity duration-150 ease-out group-hover/media:opacity-100 focus-visible:opacity-100 focus-visible:shadow-focus focus-visible:outline-none md:grid"
            >
              <ShellIcon name="chev-right" size={18} />
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
