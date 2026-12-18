import type { FeedReel } from '../../lib/types';

/**
 * The part of a reel's video that plays, in seconds: from where the person trimmed it to
 * where they ended it (never past the end of the file). Pure, so it is tested on its own.
 */
export type TrimWindow = { start: number; end: number };

/** A reel whose end isn't known yet plays this long before looping or moving on. */
const FALLBACK_SECONDS = 30;
/** Within this of the end counts as the end (timeupdate never lands exactly on it). */
const END_SLACK_SECONDS = 0.05;

export function trimWindow(
  reel: Pick<FeedReel, 'startMs' | 'endMs'>,
  videoSeconds?: number,
): TrimWindow {
  const start = Math.max(0, (reel.startMs ?? 0) / 1000);
  const hasFile = videoSeconds !== undefined && Number.isFinite(videoSeconds) && videoSeconds > 0;
  const asked = reel.endMs !== undefined && reel.endMs > 0 ? reel.endMs / 1000 : undefined;
  let end = asked ?? (hasFile ? videoSeconds : start + FALLBACK_SECONDS);
  if (hasFile) end = Math.min(end, videoSeconds);
  return { start, end: end > start ? end : start + FALLBACK_SECONDS };
}

/** How far through the window `time` is, from 0 to 1 (the progress line). */
export function playbackRatio(time: number, window: TrimWindow): number {
  const length = window.end - window.start;
  if (length <= 0) return 0;
  return Math.min(1, Math.max(0, (time - window.start) / length));
}

/** The reel has played its part (or the file ran out). */
export function hasReachedEnd(time: number, window: TrimWindow, isFileEnded = false): boolean {
  return isFileEnded || time >= window.end - END_SLACK_SECONDS;
}

/** Outside the window (before the start, or after the end): play from the start again. */
export function isOutsideWindow(time: number, window: TrimWindow): boolean {
  return time < window.start - END_SLACK_SECONDS || time >= window.end;
}
