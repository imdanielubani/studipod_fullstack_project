import { planFastStart, type FastStartPlan } from './mp4-fast-start';

/**
 * Fast start for feed videos (see mp4-fast-start.ts): the movie index moved in front of the
 * media so a browser starts playing from the first bytes. Nothing is re-encoded; the file
 * keeps its size and every frame and sound sample.
 */

/** Read and written in pieces this big when a stored video is rewritten. */
const COPY_CHUNK_BYTES = 8 * 1024 * 1024;

/** Reads bytes `start` to `end` (inclusive) of a stored file, like ObjectStorage does. */
export type InclusiveRangeReader = (start: number, end: number) => Promise<Buffer>;

/** A video already in memory (POST /feed/uploads), fast started; the same buffer when it is. */
export async function fastStartBuffer(body: Buffer): Promise<Buffer> {
  let plan: FastStartPlan;
  try {
    plan = await planFastStart(body.length, (start, end) =>
      Promise.resolve(body.subarray(start, Math.min(end, body.length))),
    );
  } catch {
    return body;
  }
  if (plan.kind !== 'rewrite') return body;
  const out = Buffer.allocUnsafe(plan.sizeBytes);
  let at = 0;
  for (const piece of plan.pieces) {
    const part = 'bytes' in piece ? piece.bytes : body.subarray(piece.start, piece.end);
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The plan for a stored video, read with a few small ranged reads (headers and `moov`). */
export function planStoredFastStart(
  sizeBytes: number,
  read: InclusiveRangeReader,
): Promise<FastStartPlan> {
  return planFastStart(sizeBytes, (start, end) => read(start, end - 1));
}

/**
 * The fast-started file from a rewrite plan, reading the media from storage in 8 MB pieces
 * straight into one buffer the size of the file (no second copy).
 */
export async function buildStoredFastStart(
  plan: Extract<FastStartPlan, { kind: 'rewrite' }>,
  read: InclusiveRangeReader,
): Promise<Buffer> {
  const out = Buffer.allocUnsafe(plan.sizeBytes);
  let at = 0;
  for (const piece of plan.pieces) {
    if ('bytes' in piece) {
      out.set(piece.bytes, at);
      at += piece.bytes.length;
      continue;
    }
    for (let start = piece.start; start < piece.end; start += COPY_CHUNK_BYTES) {
      const end = Math.min(piece.end, start + COPY_CHUNK_BYTES);
      const part = await read(start, end - 1);
      if (part.length !== end - start) throw new Error('Short read while rewriting a video');
      out.set(part, at);
      at += part.length;
    }
  }
  if (at !== plan.sizeBytes) throw new Error('Rewritten video has the wrong size');
  return out;
}

/** Where the fast-started copy of a stored video goes: next to it, `-faststart` added. */
export function fastStartKey(key: string): string {
  const dot = key.lastIndexOf('.');
  const slash = key.lastIndexOf('/');
  return dot > slash ? `${key.slice(0, dot)}-faststart${key.slice(dot)}` : `${key}-faststart`;
}
