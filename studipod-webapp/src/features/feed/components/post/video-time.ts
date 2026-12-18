'use client';

import { useEffect, useState, type RefObject } from 'react';

import { durationText } from '../../api/adapt';
import type { FeedMedia } from '../../lib/types';
import { isOutsideWindow, trimWindow, type TrimWindow } from '../reels/reel-playback';

type VideoMedia = Extract<FeedMedia, { kind: 'video' }>;

/** The part of the file that plays: a reel's trimmed part, or the whole video. */
function windowOf(media: VideoMedia, fileSeconds: number): TrimWindow | null {
  if (media.isReel && (media.startMs !== undefined || media.endMs !== undefined)) {
    return trimWindow({ startMs: media.startMs, endMs: media.endMs }, fileSeconds);
  }
  return Number.isFinite(fileSeconds) && fileSeconds > 0 ? { start: 0, end: fileSeconds } : null;
}

/**
 * The time beside a Feed video's play button: its length until the file says otherwise, then
 * the time left in it as it plays ("0:12"). A reel plays only its trimmed part, looping back
 * to where it starts. When the server stored no length, the file's own length shows once
 * it is known.
 */
export function useVideoTime(ref: RefObject<HTMLVideoElement | null>, media: VideoMedia): string {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    const update = () => {
      const window = windowOf(media, video.duration);
      if (!window) return;
      if (media.isReel && isOutsideWindow(video.currentTime, window)) {
        video.currentTime = window.start;
      }
      const time = Math.max(window.start, Math.min(window.end, video.currentTime));
      setLeft(Math.ceil(window.end - time - 0.001));
    };
    video.addEventListener('loadedmetadata', update);
    video.addEventListener('durationchange', update);
    video.addEventListener('timeupdate', update);
    if (video.readyState > 0) update();
    return () => {
      video.removeEventListener('loadedmetadata', update);
      video.removeEventListener('durationchange', update);
      video.removeEventListener('timeupdate', update);
    };
  }, [ref, media]);

  return left === null ? media.duration : durationText(Math.max(0, left));
}
