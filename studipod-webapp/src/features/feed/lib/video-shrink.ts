import { planFastStart, type FastStartPlan } from './mp4-fast-start';
import type { ConvertRequest, VideoProbe } from './video-shrink-core';
import {
  choosePreparation,
  conversionTimeCapMs,
  isTooSlow,
  isWorthSending,
  type Preparation,
} from './video-shrink-plan';
import type { VideoWorkerReply, VideoWorkerRequest } from './video-shrink.worker';

/**
 * Videos are prepared on this device before they upload, so they upload faster and play at
 * once:
 *
 * - Big phone videos (1080p or 4K at 10 to 50 Mbps) are converted to H.264 and AAC, at most
 *   1280 px on the longest side and about 2.6 Mbps, usually a fifth to a tenth of the size.
 *   For a reel only the trimmed part is converted.
 * - The new file has its index (`moov`) first, so playback starts from the first bytes.
 *   Phones write it at the end, which makes the browser fetch the end of the file first.
 * - When converting isn't possible (no WebCodecs, a codec this browser can't encode, a slow
 *   device) or not worth it (the file is small, or converting barely shrinks it), the
 *   original goes, with its index moved to the front when needed. That only reorders boxes,
 *   so the video and sound are untouched.
 *
 * Nothing here ever fails an upload: anything that goes wrong sends the original.
 */

/** Only these are converted or reordered (the types the API takes as videos). */
const PREPARED_TYPES = new Set(['video/mp4', 'video/quicktime']);

export type VideoEngine = {
  probe: (source: Blob) => Promise<VideoProbe | null>;
  convert: (
    request: ConvertRequest,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
  ) => Promise<Blob | null>;
};

export type PrepareVideoOptions = {
  /** A reel's trim, in seconds of the original: only that part is converted. */
  trim?: { start: number; end: number };
  signal?: AbortSignal;
  /** 0 to 1 while converting. */
  onProgress?: (fraction: number) => void;
  /** For tests: the converter, and whether this browser has WebCodecs. */
  engine?: VideoEngine;
  canUseWebCodecs?: boolean;
  now?: () => number;
};

export type PreparedVideo = {
  file: File;
  /** What happened, for the upload's own records and tests. */
  how: 'converted' | 'fastStart' | 'original';
  /** The file holds only the trimmed part (a reel then plays it from 0 to its end). */
  isTrimmed: boolean;
};

const aborted = () => new DOMException('The upload was cancelled.', 'AbortError');

/** Reads byte ranges of a file in the browser. */
function blobReader(blob: Blob) {
  return async (start: number, end: number): Promise<Uint8Array> =>
    new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

async function fastStartPlan(file: Blob): Promise<FastStartPlan> {
  try {
    return await planFastStart(file.size, blobReader(file));
  } catch {
    return { kind: 'unsupported', reason: 'unreadable' };
  }
}

/** The new file from a rewrite plan: the moved index and slices of the original. */
function applyPlan(file: File, plan: Extract<FastStartPlan, { kind: 'rewrite' }>): File {
  const parts = plan.pieces.map((piece) =>
    'bytes' in piece ? piece.bytes.slice() : file.slice(piece.start, piece.end),
  );
  return new File(parts, file.name, { type: file.type, lastModified: file.lastModified });
}

function renamedMp4(name: string): string {
  return `${name.replace(/\.[^./\\]*$/, '') || 'video'}.mp4`;
}

function hasWebCodecs(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
}

/**
 * Converts within the time cap: gives up (null) once the pace shows it would run past it.
 * Rejects only when the person cancelled.
 */
async function convertInTime(
  engine: VideoEngine,
  request: ConvertRequest,
  seconds: number,
  options: PrepareVideoOptions,
): Promise<Blob | null> {
  const now = options.now ?? (() => Date.now());
  const capMs = conversionTimeCapMs(seconds);
  const started = now();
  const controller = new AbortController();
  const stop = () => controller.abort();
  options.signal?.addEventListener('abort', stop, { once: true });
  let progress = 0;
  const check = () => {
    if (isTooSlow(now() - started, progress, capMs)) controller.abort();
  };
  const timer = setInterval(check, 1_000);
  try {
    const blob = await engine
      .convert(
        request,
        (fraction) => {
          progress = fraction;
          options.onProgress?.(Math.min(1, Math.max(0, fraction)));
          check();
        },
        controller.signal,
      )
      .catch(() => null);
    if (options.signal?.aborted) throw aborted();
    return controller.signal.aborted ? null : blob;
  } finally {
    clearInterval(timer);
    options.signal?.removeEventListener('abort', stop);
  }
}

/**
 * Prepares one video for upload; resolves with the file to send. Rejects only with an
 * AbortError when `signal` is aborted.
 */
export async function prepareVideo(
  file: File,
  options: PrepareVideoOptions = {},
): Promise<PreparedVideo> {
  const original: PreparedVideo = { file, how: 'original', isTrimmed: false };
  if (!PREPARED_TYPES.has(file.type) || file.size === 0) return original;
  const plan = await fastStartPlan(file);
  if (options.signal?.aborted) throw aborted();
  const engine = options.engine ?? defaultEngine();
  const canUseWebCodecs = options.canUseWebCodecs ?? hasWebCodecs();
  const probe = canUseWebCodecs ? await engine.probe(file).catch(() => null) : null;
  if (options.signal?.aborted) throw aborted();
  const preparation: Preparation = choosePreparation(
    {
      sizeBytes: file.size,
      durationSeconds: probe?.durationSeconds ?? 0,
      width: probe?.width ?? 0,
      height: probe?.height ?? 0,
      isFastStart: plan.kind !== 'rewrite',
    },
    !!probe?.canConvert,
  );
  if (preparation.kind === 'convert' && probe) {
    const trim = options.trim;
    const seconds = trim ? trim.end - trim.start : probe.durationSeconds;
    const converted = await convertInTime(
      engine,
      {
        source: file,
        width: preparation.width,
        height: preparation.height,
        ...(trim ? { trim } : {}),
      },
      seconds,
      options,
    );
    if (converted && isWorthSending(converted.size, file.size)) {
      const name = renamedMp4(file.name);
      return {
        file: new File([converted], name, { type: 'video/mp4', lastModified: file.lastModified }),
        how: 'converted',
        isTrimmed: !!trim,
      };
    }
  }
  if (plan.kind === 'rewrite')
    return { file: applyPlan(file, plan), how: 'fastStart', isTrimmed: false };
  return original;
}

// The default engine: a worker, or the page when workers can't load the converter.

type Pending = {
  resolve: (value: never) => void;
  onProgress?: (fraction: number) => void;
};

let worker: Worker | null = null;
let isWorkerBroken = false;
let nextJob = 1;
const pending = new Map<number, Pending>();

function settleAll(): void {
  const jobs = [...pending.values()];
  pending.clear();
  jobs.forEach((job) => job.resolve(null as never));
}

function startWorker(): Worker | null {
  if (worker || isWorkerBroken || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./video-shrink.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    isWorkerBroken = true;
    return null;
  }
  worker.onmessage = (event: MessageEvent<VideoWorkerReply>) => {
    const reply = event.data;
    const job = pending.get(reply.id);
    if (!job) return;
    if (reply.type === 'progress') {
      job.onProgress?.(reply.fraction);
      return;
    }
    pending.delete(reply.id);
    job.resolve((reply.type === 'probe' ? reply.probe : reply.blob) as never);
  };
  worker.onerror = () => {
    // The worker failed to load or crashed: the page does the work from now on.
    isWorkerBroken = true;
    worker?.terminate();
    worker = null;
    settleAll();
  };
  return worker;
}

/** A worker that doesn't answer a probe by now is given up on. */
const PROBE_TIMEOUT_MS = 15_000;

/** Gives up waiting on a job: it resolves null, and a late answer is ignored. */
function release(id: number): void {
  const job = pending.get(id);
  pending.delete(id);
  job?.resolve(null as never);
}

function ask<T>(message: VideoWorkerRequest, onProgress?: (fraction: number) => void): Promise<T> {
  const target = startWorker();
  if (!target) return Promise.resolve(null as T);
  return new Promise<T>((resolve) => {
    pending.set(message.id, { resolve: resolve as (value: never) => void, onProgress });
    target.postMessage(message);
  });
}

const pageCore = () => import('./video-shrink-core');

const workerEngine: VideoEngine = {
  async probe(source) {
    if (!startWorker()) return (await pageCore()).probeVideo(source);
    const id = nextJob++;
    const timer = setTimeout(() => release(id), PROBE_TIMEOUT_MS);
    try {
      return await ask<VideoProbe | null>({ id, type: 'probe', source });
    } finally {
      clearTimeout(timer);
    }
  },
  async convert(request, onProgress, signal) {
    if (!startWorker()) return (await pageCore()).convertVideo(request, onProgress, signal);
    const id = nextJob++;
    // Cancelling (or giving up as too slow) stops the worker and stops waiting for it.
    const cancel = () => {
      worker?.postMessage({ id, type: 'cancel' } satisfies VideoWorkerRequest);
      release(id);
    };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      return await ask<Blob | null>({ id, type: 'convert', request }, onProgress);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  },
};

function defaultEngine(): VideoEngine {
  return workerEngine;
}
