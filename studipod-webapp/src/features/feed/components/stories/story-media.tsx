'use client';

import { useEffect, useRef } from 'react';

import type { ApiStory } from '../../api/stories';

type StoryMediaProps = {
  story: ApiStory;
  /** The video plays (not paused, held or behind a dialog). */
  isPlaying: boolean;
  /** Writing a reply: the video plays again from its start instead of moving on. */
  isLooping: boolean;
  isMuted: boolean;
  /** A video's progress, 0 to 1. */
  onProgress: (fraction: number) => void;
  onEnded: () => void;
};

/**
 * A story's photo or video, filling the card without cropping. Videos play inline from their
 * start, pause while the story is held, and move on when they end; while a reply is being
 * written they keep playing and start again at the end instead.
 */
export function StoryMedia({
  story,
  isPlaying,
  isLooping,
  isMuted,
  onProgress,
  onEnded,
}: StoryMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) void video.play?.()?.catch(() => undefined);
    else video.pause?.();
  }, [isPlaying, story.id]);

  if (story.kind === 'video' && story.url) {
    return (
      <video
        ref={videoRef}
        key={story.id}
        src={story.url}
        poster={story.posterUrl ?? undefined}
        muted={isMuted}
        playsInline
        autoPlay
        preload="auto"
        loop={isLooping}
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          if (duration > 0) onProgress(currentTime / duration);
        }}
        onEnded={(event) => {
          if (!isLooping) {
            onEnded();
            return;
          }
          // Some browsers still end a looping video once: start it again.
          const video = event.currentTarget;
          video.currentTime = 0;
          void video.play?.()?.catch(() => undefined);
        }}
        className="absolute inset-0 size-full object-contain"
      />
    );
  }

  const src = story.kind === 'photo' ? story.url : story.posterUrl;
  if (!src) return null;
  return (
    // A signed, short-lived link from private storage: not for the image optimiser.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={story.id}
      src={src}
      alt=""
      draggable={false}
      className="absolute inset-0 size-full object-contain select-none"
    />
  );
}
