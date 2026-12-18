import { FEED_PHOTOS } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import {
  buildPost,
  DEFAULT_REEL_AUDIENCE,
  formatDuration,
  isTooBig,
  megabytes,
  mediaKindOf,
  REEL_MAX_SECONDS,
  REEL_MIN_SECONDS,
  type AudienceChoice,
} from './composer-model';

/** The video of a new reel: a file from this device, or one of the sample recent videos. */
export type ReelVideo = {
  /** The video file; sample videos have none and show their still. */
  src: string | null;
  poster: string;
  durationSeconds: number;
  name: string;
  isObjectUrl: boolean;
  /** The chosen file, sent when the reel is shared (with the API). */
  file?: File;
};

export type ReelProblem =
  { type: 'wrongType'; name: string } | { type: 'tooBig'; name: string; size: string };

export type ReelDraft = {
  video: ReelVideo | null;
  start: number;
  end: number;
  /** 0 to 4: which of the five frames is the cover. */
  coverIndex: number;
  caption: string;
  audience: AudienceChoice;
  areCommentsOff: boolean;
  isMuted: boolean;
  problem: ReelProblem | null;
};

export const COVER_COUNT = 5;
export const STRIP_COUNT = 9;

export const EMPTY_REEL_DRAFT: ReelDraft = {
  video: null,
  start: 0,
  end: 0,
  coverIndex: 0,
  caption: '',
  audience: DEFAULT_REEL_AUDIENCE,
  areCommentsOff: false,
  isMuted: false,
  problem: null,
};

/**
 * "Recent videos" on phones: sample stills and lengths (the browser can't list a gallery).
 * Sample only: with the API, phones show just "Choose a video".
 */
export const RECENT_VIDEOS: ReadonlyArray<{ id: string; poster: string; seconds: number }> = [
  { id: 'recent-1', poster: FEED_PHOTOS.diabetes, seconds: 58 },
  { id: 'recent-2', poster: FEED_PHOTOS.heart, seconds: 75 },
  { id: 'recent-3', poster: FEED_PHOTOS.studyTable, seconds: 28 },
  { id: 'recent-4', poster: FEED_PHOTOS.ultrasound, seconds: 55 },
  { id: 'recent-5', poster: FEED_PHOTOS.oralPractice, seconds: 19 },
  { id: 'recent-6', poster: FEED_PHOTOS.cardiacOutput, seconds: 90 },
  { id: 'recent-7', poster: FEED_PHOTOS.diabetes, seconds: 36 },
  { id: 'recent-8', poster: FEED_PHOTOS.studyTable, seconds: 130 },
  { id: 'recent-9', poster: FEED_PHOTOS.heart, seconds: 47 },
];

/** Whether the trimmed part is a length a reel can be (1 to 90 seconds). */
export function isReelLengthAllowed(draft: Pick<ReelDraft, 'start' | 'end'>): boolean {
  const length = draft.end - draft.start;
  return length >= REEL_MIN_SECONDS && length <= REEL_MAX_SECONDS;
}

/** Checks a chosen file before it becomes the reel. */
export function reelFileProblem(file: File): ReelProblem | null {
  if (mediaKindOf(file.type) !== 'video') return { type: 'wrongType', name: file.name };
  if (isTooBig('video', file.size))
    return { type: 'tooBig', name: file.name, size: megabytes(file.size) };
  return null;
}

/** A newly chosen video, trimmed to the first 90 seconds. */
export function withVideo(draft: ReelDraft, video: ReelVideo): ReelDraft {
  return {
    ...draft,
    video,
    start: 0,
    end: Math.min(video.durationSeconds, REEL_MAX_SECONDS),
    coverIndex: 0,
    problem: null,
  };
}

/** Keeps the trim inside the video, at least a second and at most 90 seconds long. */
export function clampTrim(
  duration: number,
  start: number,
  end: number,
  moved: 'start' | 'end',
): { start: number; end: number } {
  const min = Math.min(REEL_MIN_SECONDS, duration);
  let nextStart = Math.max(0, Math.min(start, duration - min));
  let nextEnd = Math.min(duration, Math.max(end, min));
  if (moved === 'start') {
    nextStart = Math.min(nextStart, nextEnd - min);
    nextEnd = Math.min(nextEnd, nextStart + REEL_MAX_SECONDS);
  } else {
    nextEnd = Math.max(nextEnd, nextStart + min);
    nextStart = Math.max(nextStart, nextEnd - REEL_MAX_SECONDS);
  }
  return { start: Math.max(0, nextStart), end: Math.min(duration, nextEnd) };
}

/** Seconds into the video of each cover choice, spread across the trimmed part. */
export function coverTime(draft: ReelDraft, index: number): number {
  return draft.start + ((draft.end - draft.start) * index) / (COVER_COUNT - 1);
}

/** The strip frame closest to a time, for videos read on this device. */
export function nearestFrame(
  frames: readonly string[] | null,
  duration: number,
  time: number,
): string | null {
  if (!frames || frames.length === 0 || duration <= 0) return null;
  const index = Math.round((time / duration) * (frames.length - 1));
  return frames[Math.min(frames.length - 1, Math.max(0, index))] ?? null;
}

/** Your new reel as a post: one vertical video with the Reel badge. */
export function buildReelPost(draft: ReelDraft, id: string, poster: string, alt: string): FeedPost {
  const reel = buildPost({
    id,
    caption: draft.caption,
    media: [
      {
        id: `${id}-video`,
        kind: 'video',
        poster,
        alt,
        duration: formatDuration(draft.end - draft.start),
        isReel: true,
      },
    ],
    aspect: '4:5',
    audience: draft.audience,
    areCommentsOff: draft.areCommentsOff,
  });
  return reel;
}
