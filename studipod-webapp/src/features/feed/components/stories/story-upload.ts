import { isApiError } from '@/lib/api/api-error';

import { isFeedLive } from '../../api';
import { FEED_ERROR_CODES } from '../../api/contract';
import { addSampleUpload } from '../../api/sample-stories-api';
import { STORY_ERROR_CODES, STORY_RULES } from '../../api/stories';
import { uploadFile } from '../composer/live-upload';
import { readVideo } from '../composer/video-frames';

/**
 * Sending a story's file: with the API, the Feed's own upload (photos made smaller on this
 * device first, videos prepared and sent with a cover); on the sample it stays on this device.
 */

export type StoryFileKind = 'photo' | 'video';

export type StoryProblem =
  'wrongType' | 'videoTooLong' | 'tooBig' | 'tooMany' | 'cantPost' | 'failed';

export function storyKindOf(file: File): StoryFileKind | null {
  if (file.type.startsWith('image/')) return 'photo';
  if (file.type.startsWith('video/')) return 'video';
  return null;
}

/** A video's length in seconds, or null when this browser can't read it (the server checks). */
export async function videoSeconds(src: string): Promise<number | null> {
  const info = await readVideo(src, []);
  return info && info.durationSeconds > 0 ? info.durationSeconds : null;
}

export function isTooLong(seconds: number | null): boolean {
  // A little slack for rounding: the server allows whole seconds up to the limit.
  return seconds !== null && seconds > STORY_RULES.videoMaxSeconds + 0.5;
}

type SendInput = {
  file: File;
  kind: StoryFileKind;
  src: string;
  durationSeconds: number | null;
  onProgress: (stage: 'preparing' | 'uploading', percent: number) => void;
  signal: AbortSignal;
};

/** Sends the file; resolves with the upload id `create` takes. */
export async function sendStoryFile(input: SendInput): Promise<string> {
  if (!isFeedLive()) {
    input.onProgress('uploading', 100);
    return addSampleUpload({
      kind: input.kind,
      url: input.src,
      posterUrl: null,
      width: null,
      height: null,
      durationSeconds: input.durationSeconds === null ? null : Math.round(input.durationSeconds),
      sizeBytes: input.file.size,
    }).id;
  }
  const upload = await uploadFile({
    file: input.file,
    kind: input.kind,
    src: input.src,
    signal: input.signal,
    onPreparing: (percent) => input.onProgress('preparing', percent),
    onProgress: (percent) => input.onProgress('uploading', percent),
  });
  return upload.id;
}

/** What went wrong, in the words New story shows. */
export function storyProblemOf(error: unknown): StoryProblem {
  if (!isApiError(error)) return 'failed';
  if (error.status === 413 || error.code === FEED_ERROR_CODES.fileTooLarge) return 'tooBig';
  if (error.status === 429 || error.code === STORY_ERROR_CODES.tooManyStories) return 'tooMany';
  if (error.code === STORY_ERROR_CODES.videoTooLong) return 'videoTooLong';
  if (
    error.code === STORY_ERROR_CODES.emailNotVerified ||
    error.code === STORY_ERROR_CODES.postingPaused
  ) {
    return 'cantPost';
  }
  return 'failed';
}
