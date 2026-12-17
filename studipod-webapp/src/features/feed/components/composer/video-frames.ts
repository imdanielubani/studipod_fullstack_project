'use client';

import { useEffect, useState } from 'react';

/**
 * Reads a video chosen on this device: its length and stills at given times, drawn to a
 * canvas as JPEG data URLs (covers, the trim strip and the post's poster). Nothing leaves the
 * device. Where a browser can't decode the file, it resolves with no stills and the composer
 * uses a sample poster instead.
 */

const FRAME_WIDTH = 360;
const LOAD_TIMEOUT_MS = 8_000;

function canReadVideo(): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  return typeof canvas.getContext === 'function' && !navigator.userAgent.includes('jsdom');
}

function once(target: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), LOAD_TIMEOUT_MS);
    const done = () => {
      window.clearTimeout(timer);
      target.removeEventListener('error', fail);
      resolve();
    };
    const fail = () => {
      window.clearTimeout(timer);
      reject(new Error('unreadable'));
    };
    target.addEventListener(event, done, { once: true });
    target.addEventListener('error', fail, { once: true });
  });
}

function draw(video: HTMLVideoElement): string | null {
  const canvas = document.createElement('canvas');
  const scale = FRAME_WIDTH / Math.max(1, video.videoWidth);
  canvas.width = FRAME_WIDTH;
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export type VideoInfo = { durationSeconds: number; frames: readonly string[] };

/** The video's length and a still at each time (seconds; clamped to the video). */
export async function readVideo(src: string, times: readonly number[]): Promise<VideoInfo | null> {
  if (!canReadVideo()) return null;
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.playsInline = true;
  video.src = src;
  try {
    await once(video, 'loadeddata');
    const durationSeconds = Number.isFinite(video.duration) ? video.duration : 0;
    const frames: string[] = [];
    for (const time of times) {
      video.currentTime = Math.min(Math.max(0, time), Math.max(0, durationSeconds - 0.05));
      await once(video, 'seeked');
      const frame = draw(video);
      if (frame) frames.push(frame);
    }
    return { durationSeconds, frames };
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

/** Stills spread evenly between `start` and `end` seconds of a video file, or null until read. */
export function useVideoFrames(
  src: string | null,
  start: number,
  end: number,
  count: number,
): readonly string[] | null {
  const [frames, setFrames] = useState<{ key: string; frames: readonly string[] } | null>(null);
  const key = `${src}|${start.toFixed(1)}|${end.toFixed(1)}|${count}`;

  useEffect(() => {
    if (!src) return undefined;
    let isCurrent = true;
    const span = Math.max(0, end - start);
    const times = Array.from({ length: count }, (_, index) =>
      count === 1 ? start : start + (span * index) / (count - 1),
    );
    void readVideo(src, times).then((info) => {
      if (isCurrent && info && info.frames.length > 0) setFrames({ key, frames: info.frames });
    });
    return () => {
      isCurrent = false;
    };
  }, [src, start, end, count, key]);

  return frames?.key === key ? frames.frames : null;
}
