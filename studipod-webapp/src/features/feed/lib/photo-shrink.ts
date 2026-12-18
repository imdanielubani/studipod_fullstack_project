import {
  drawSmaller,
  offscreenCanvas,
  outputTypeFor,
  type SavingCanvas,
  type ShrinkRequest,
} from './photo-shrink-core';

/**
 * Photos are made smaller on this device before they upload: the longest side fitted inside
 * what the server keeps anyway (2160 px; cover stills 1080 px), saved again at 85%. Phone
 * photos of 4 to 12 MB become a few hundred KB, so they upload many times faster, and camera
 * details such as location never leave the device. The server still checks and processes
 * every photo; this only saves time. Anything that goes wrong sends the original.
 */

/** Matches the server's FEED_CANDIDATE_RULES.maxImageSide. */
export const PHOTO_MAX_SIDE = 2160;
/** Matches the server's FEED_CANDIDATE_RULES.posterMaxSide. */
export const POSTER_MAX_SIDE = 1080;
const QUALITY = 0.85;
/** Photos this small upload quickly as they are. */
export const SMALL_PHOTO_BYTES = 1024 * 1024;
const SMALL_POSTER_BYTES = 200 * 1024;
/** A worker that doesn't answer by now is given up on (the original is sent). */
const WORKER_TIMEOUT_MS = 20_000;

export type PhotoEncoder = (source: Blob, request: ShrinkRequest) => Promise<Blob | null>;

export type ShrinkOptions = {
  maxSide?: number;
  /** Smaller files are kept as they are. */
  keepBelowBytes?: number;
  encode?: PhotoEncoder;
};

/** Shrinks one photo; resolves with the smaller copy, or `source` itself. Never rejects. */
export async function shrinkImage(source: Blob, options: ShrinkOptions = {}): Promise<Blob> {
  const { maxSide = PHOTO_MAX_SIDE, keepBelowBytes = SMALL_PHOTO_BYTES, encode } = options;
  const type = outputTypeFor(source.type);
  if (!type || source.size <= keepBelowBytes) return source;
  let smaller: Blob | null = null;
  try {
    smaller = await (encode ?? defaultEncoder())(source, { maxSide, type, quality: QUALITY });
  } catch {
    return source;
  }
  return smaller && smaller.size < source.size ? smaller : source;
}

/** A chosen photo, shrunk, as a file with the right type and extension. */
export async function shrinkPhoto(file: File, options: ShrinkOptions = {}): Promise<File> {
  const smaller = await shrinkImage(file, options);
  if (smaller === file) return file;
  return new File([smaller], renamed(file.name, smaller.type), {
    type: smaller.type,
    lastModified: file.lastModified,
  });
}

/** A video's cover still, shrunk to what the server keeps. */
export function shrinkPoster(poster: Blob, options: ShrinkOptions = {}): Promise<Blob> {
  return shrinkImage(poster, {
    maxSide: POSTER_MAX_SIDE,
    keepBelowBytes: SMALL_POSTER_BYTES,
    ...options,
  });
}

function renamed(name: string, type: string): string {
  const extension = type === 'image/webp' ? 'webp' : 'jpg';
  const base = name.replace(/\.[^./\\]*$/, '') || 'photo';
  return `${base}.${extension}`;
}

/** In a worker where the browser can draw off the page; otherwise on the page. */
function defaultEncoder(): PhotoEncoder {
  if (typeof createImageBitmap !== 'function') return () => Promise.resolve(null);
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    return encodeInWorker;
  }
  return (source, request) => drawSmaller(source, request, pageCanvas);
}

/** A <canvas> on the page (browsers without OffscreenCanvas). */
function pageCanvas(width: number, height: number): SavingCanvas {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return {
    getContext: () => canvas.getContext('2d'),
    save: (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality)),
  };
}

type Pending = { resolve: (blob: Blob | null) => void; timer: ReturnType<typeof setTimeout> };

let worker: Worker | null = null;
let isWorkerBroken = false;
let nextJob = 1;
const pending = new Map<number, Pending>();

function settle(id: number, blob: Blob | null): void {
  const job = pending.get(id);
  if (!job) return;
  pending.delete(id);
  clearTimeout(job.timer);
  job.resolve(blob);
}

function startWorker(): Worker | null {
  if (worker || isWorkerBroken) return worker;
  try {
    worker = new Worker(new URL('./photo-shrink.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    isWorkerBroken = true;
    return null;
  }
  worker.onmessage = (event: MessageEvent<{ id: number; blob: Blob | null }>) =>
    settle(event.data.id, event.data.blob);
  worker.onerror = () => {
    // The worker failed to load or crashed: send the originals from now on.
    isWorkerBroken = true;
    worker?.terminate();
    worker = null;
    [...pending.keys()].forEach((id) => settle(id, null));
  };
  return worker;
}

const encodeInWorker: PhotoEncoder = (source, request) => {
  const target = startWorker();
  if (!target) return drawSmaller(source, request, offscreenCanvas);
  const id = nextJob++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => settle(id, null), WORKER_TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    target.postMessage({ id, source, request });
  });
};
