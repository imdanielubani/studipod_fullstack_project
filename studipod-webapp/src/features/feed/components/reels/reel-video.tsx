'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedReel } from '../../lib/types';
import { hasReachedEnd, isOutsideWindow, playbackRatio, trimWindow } from './reel-playback';
import { useStableVideoSrc } from './stable-video-src';

/** Whether a reel plays as a real video (and the state its player reports back). */
export type ReelVideo = {
  /** A real video plays (false for sample reels and when the file won't load). */
  usesVideo: boolean;
  isBuffering: boolean;
  setIsBuffering: (isBuffering: boolean) => void;
  onFailed: (src: string) => void;
};

/**
 * A reel plays its video when it has one, is near the screen (`isLoaded`), and the file
 * hasn't failed; otherwise its still shows and the caller's clock moves the progress line.
 */
export function useReelVideo(reel: FeedReel, isLoaded = true): ReelVideo {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState(false);
  return {
    usesVideo: isLoaded && !!reel.src && failedSrc !== reel.src,
    isBuffering,
    setIsBuffering,
    onFailed: setFailedSrc,
  };
}

export type ReelPlayback = {
  /** The reel on screen; leaving it pauses and rewinds it. */
  isActive: boolean;
  isPlaying: boolean;
  /** Reels page: plays its part again and again. Partner reels: moves on at the end. */
  isLooping: boolean;
  /** The progress line, moved with a transform as the video plays. */
  barRef: RefObject<HTMLElement | null>;
  onEnd: () => void;
  /** The first time the video actually plays (it counts as watched then). */
  onStarted?: () => void;
};

/** Browsers block sound until the page has been tapped: then it plays muted instead. */
function playOrMute(video: HTMLVideoElement, onBlocked: () => void) {
  const playing = video.play() as Promise<void> | undefined;
  playing?.catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotAllowedError' && !video.muted) {
      onBlocked();
    }
  });
}

/**
 * The video itself: plays only while on screen and not paused, from where it was trimmed to
 * where it ends, looping or moving on. The progress line follows the video's own time every
 * frame. Sound follows the one Mute choice.
 */
function ReelVideoPlayer({
  reel,
  video,
  isActive,
  isPlaying,
  isLooping,
  barRef,
  onEnd,
  onStarted,
}: ReelPlayback & { reel: FeedReel; video: ReelVideo }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { src, retryWithLatest } = useStableVideoSrc(reel.src);
  const isMuted = useFeedStore((state) => state.isMuted);
  const setMuted = useFeedStore((state) => state.setMuted);
  const callbacks = useRef({ onEnd, onStarted });
  const hasStarted = useRef(false);
  const hasEnded = useRef(false);
  useEffect(() => {
    callbacks.current = { onEnd, onStarted };
  });

  // Sound: React doesn't keep the `muted` attribute in step, so set the property too.
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = isMuted;
  }, [isMuted]);

  // Play only the reel on screen, only while it isn't paused; leaving rewinds it.
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (isActive && isPlaying) {
      playOrMute(element, () => setMuted(true));
      return;
    }
    element.pause();
    if (isActive) return;
    hasEnded.current = false;
    if (element.readyState > 0) element.currentTime = trimWindow(reel, element.duration).start;
    if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
  }, [isActive, isPlaying, isMuted, reel, barRef, setMuted]);

  // The line follows the video every frame; at the end it loops or moves on.
  useEffect(() => {
    const element = videoRef.current;
    if (!element || !isActive || !isPlaying) return undefined;
    let frame = 0;
    const tick = () => {
      const window = trimWindow(reel, element.duration);
      const time = element.currentTime;
      if (barRef.current) barRef.current.style.transform = `scaleX(${playbackRatio(time, window)})`;
      if (element.readyState > 0 && hasReachedEnd(time, window, element.ended)) {
        if (isLooping) {
          element.currentTime = window.start;
          if (element.paused) playOrMute(element, () => setMuted(true));
        } else if (!hasEnded.current) {
          hasEnded.current = true;
          element.pause();
          callbacks.current.onEnd();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isActive, isPlaying, isLooping, reel, barRef, setMuted]);

  const { setIsBuffering, onFailed } = video;
  return (
    <video
      ref={videoRef}
      src={src}
      poster={reel.poster || undefined}
      muted={isMuted}
      playsInline
      preload={isActive ? 'auto' : 'metadata'}
      disablePictureInPicture
      aria-hidden
      tabIndex={-1}
      className="absolute inset-0 size-full object-cover"
      onLoadedMetadata={(event) => {
        const element = event.currentTarget;
        const window = trimWindow(reel, element.duration);
        if (isOutsideWindow(element.currentTime, window)) element.currentTime = window.start;
      }}
      onPlaying={() => {
        setIsBuffering(false);
        if (hasStarted.current) return;
        hasStarted.current = true;
        callbacks.current.onStarted?.();
      }}
      onEnded={(event) => {
        const element = event.currentTarget;
        if (isLooping) {
          element.currentTime = trimWindow(reel, element.duration).start;
          playOrMute(element, () => setMuted(true));
        } else if (!hasEnded.current) {
          hasEnded.current = true;
          callbacks.current.onEnd();
        }
      }}
      onWaiting={() => setIsBuffering(true)}
      onStalled={() => setIsBuffering(true)}
      onCanPlay={() => setIsBuffering(false)}
      onError={() => {
        // An expired link: carry on with the newest one before giving up on the file.
        if (retryWithLatest()) return;
        setIsBuffering(false);
        onFailed(reel.src ?? '');
      }}
    />
  );
}

/** Next can't resize files from the API's storage: those load as they are. */
function isRemote(src: string): boolean {
  return /^https?:\/\//.test(src) || src.startsWith('blob:');
}

/** A reel's still (from the sample or the API); nothing when it has none. */
export function ReelPoster({
  src,
  alt,
  sizes,
  priority,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (!src) return null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={isRemote(src)}
      className={className}
    />
  );
}

/**
 * The still with the video over it (when the reel has one), and a small spinner while the
 * video waits for data. A file that won't load leaves the still.
 */
export function ReelMedia({
  reel,
  video,
  playback,
  sizes,
  priority,
  posterClassName,
}: {
  reel: FeedReel;
  video: ReelVideo;
  playback: ReelPlayback;
  sizes: string;
  priority?: boolean;
  posterClassName?: string;
}) {
  const t = useTranslations('Feed.Reels');
  const isBuffering =
    video.usesVideo && playback.isActive && playback.isPlaying && video.isBuffering;
  return (
    <>
      <ReelPoster
        src={reel.poster}
        alt={reel.alt}
        sizes={sizes}
        priority={priority}
        className={cn('object-cover', posterClassName)}
      />
      {video.usesVideo ? <ReelVideoPlayer reel={reel} video={video} {...playback} /> : null}
      {isBuffering ? (
        <span
          role="status"
          className="pointer-events-none absolute inset-0 grid place-items-center"
        >
          <span className="sr-only">{t('buffering')}</span>
          <span
            aria-hidden
            className="size-9 animate-spin rounded-full border-[3px] border-white/30 border-t-white motion-reduce:animate-none"
          />
        </span>
      ) : null}
    </>
  );
}
