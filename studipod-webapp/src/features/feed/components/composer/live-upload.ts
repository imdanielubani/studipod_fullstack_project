import { getFeedApi, FEED_ERROR_CODES } from '../../api';
import { isApiError } from '@/lib/api/api-error';

import { shrinkPhoto, shrinkPoster } from '../../lib/photo-shrink';

import type { DraftMediaStatus, MediaKind } from './composer-model';
import { readVideo } from './video-frames';

/**
 * Real uploads for New post and New reel: each file goes on its own with its progress, so a
 * tile can show it and Retry can send it again. Photos and cover stills are made smaller on
 * this device first (lib/photo-shrink); videos go straight to storage when they can (see
 * api/direct-upload).
 */

/** A JPEG data URL (a still drawn on this device) as a file to send. */
export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/.exec(dataUrl);
  if (!match) return null;
  const [, type, isBase64, data = ''] = match;
  if (!isBase64) return new Blob([decodeURIComponent(data)], { type });
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type });
}

/** A video's first frame as its cover, when the browser can read the file. */
async function firstFrame(src: string): Promise<Blob | undefined> {
  const info = await readVideo(src, [0]);
  const frame = info?.frames[0];
  return frame ? (dataUrlToBlob(frame) ?? undefined) : undefined;
}

export type UploadInput = {
  file: File;
  kind: MediaKind;
  /** An object URL of the file, to draw a video's cover from. */
  src: string;
  /** A cover already chosen (reels); otherwise a video sends its first frame. */
  poster?: Blob;
  /** 0 to 100. */
  onProgress: (percent: number) => void;
  /** Every byte is sent; the server is checking and saving it. */
  onSent?: () => void;
  signal: AbortSignal;
};

/** Sends one file; resolves with the API's upload id. */
export async function uploadFile(input: UploadInput): Promise<string> {
  const still =
    input.kind === 'video' ? (input.poster ?? (await firstFrame(input.src))) : undefined;
  const poster = still ? await shrinkPoster(still) : undefined;
  const file = input.kind === 'photo' ? await shrinkPhoto(input.file) : input.file;
  if (input.signal.aborted) throw new DOMException('The upload was cancelled.', 'AbortError');
  const upload = await getFeedApi().upload(file, file.name, {
    signal: input.signal,
    ...(poster ? { poster } : {}),
    onProgress: (fraction) => input.onProgress(Math.min(99, Math.round(fraction * 100))),
    ...(input.onSent ? { onSent: input.onSent } : {}),
  });
  return upload.id;
}

/** What a failed upload shows: too big (413), or failed with Retry. */
export function failedStatus(error: unknown): Extract<DraftMediaStatus, 'tooBig' | 'failed'> {
  return isApiError(error) && (error.status === 413 || error.code === FEED_ERROR_CODES.fileTooLarge)
    ? 'tooBig'
    : 'failed';
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
