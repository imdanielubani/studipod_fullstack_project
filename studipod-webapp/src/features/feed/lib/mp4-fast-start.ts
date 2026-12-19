/**
 * "Fast start" for MP4 and QuickTime files, without re-encoding anything.
 *
 * A player can't show the first frame until it has read the `moov` box (the index of every
 * frame). Phones usually write it after the video data (`ftyp, mdat, moov`), so a browser
 * has to fetch the end of the file, or most of it, before playback starts. This moves `moov`
 * in front of the first `mdat` and adds its size to every chunk offset in `stco` and `co64`
 * that pointed at data now further along. The file keeps exactly the same bytes otherwise,
 * so its size doesn't change.
 *
 * The plan reads only box headers and the `moov` box; the media itself is described as byte
 * ranges of the original, so the caller can stitch the new file together without holding
 * two copies (a Blob in the browser, ranged reads on the server).
 *
 * Pure and environment-neutral (Uint8Array and DataView only). The same file lives in the
 * webapp (src/features/feed/lib/mp4-fast-start.ts) and the API
 * (src/modules/file-storage/mp4-fast-start.ts); change both together.
 */

/** Reads bytes `start` (inclusive) to `end` (exclusive) of the file; fewer at its end. */
export type ByteReader = (start: number, end: number) => Promise<Uint8Array>;

/** A piece of the new file: new bytes, or a byte range (`end` exclusive) of the original. */
export type FastStartPiece =
  { readonly bytes: Uint8Array } | { readonly start: number; readonly end: number };

export type FastStartPlan =
  /** `moov` already comes before the media (or the file is fragmented): nothing to do. */
  | { readonly kind: 'ready' }
  /** Not a file this can rewrite safely; leave it as it is. */
  | { readonly kind: 'unsupported'; readonly reason: string }
  | {
      readonly kind: 'rewrite';
      readonly pieces: readonly FastStartPiece[];
      readonly sizeBytes: number;
    };

/** Real files have a handful of top-level boxes; more means a broken or hostile file. */
const MAX_TOP_LEVEL_BOXES = 64;
/** A 10 minute phone video has a `moov` of a few MB; refuse anything absurd. */
export const MAX_MOVIE_BOX_BYTES = 64 * 1024 * 1024;
const MAX_DEPTH = 8;
const HEADER = 8;
const LARGE_HEADER = 16;
const UINT32_MAX = 0xffffffff;
/** Boxes inside `moov` that hold the boxes leading to `stco` and `co64`. */
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

type TopBox = { readonly type: string; readonly start: number; readonly end: number };

function boxType(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The top-level boxes, from their headers only; null when the layout is broken. */
async function topLevelBoxes(sizeBytes: number, read: ByteReader): Promise<TopBox[] | null> {
  const boxes: TopBox[] = [];
  let offset = 0;
  while (offset < sizeBytes) {
    if (boxes.length >= MAX_TOP_LEVEL_BOXES || offset + HEADER > sizeBytes) return null;
    const header = await read(offset, Math.min(sizeBytes, offset + LARGE_HEADER));
    if (header.length < HEADER) return null;
    const data = view(header);
    let size = data.getUint32(0);
    let headerSize = HEADER;
    if (size === 1) {
      if (header.length < LARGE_HEADER) return null;
      size = Number(data.getBigUint64(8));
      headerSize = LARGE_HEADER;
    } else if (size === 0) {
      size = sizeBytes - offset;
    }
    if (size < headerSize || offset + size > sizeBytes) return null;
    boxes.push({ type: boxType(header, 4), start: offset, end: offset + size });
    offset += size;
  }
  return boxes;
}

type Patch = { readonly from: number; readonly to: number; readonly shift: number };

/**
 * Adds `shift` to every chunk offset in [from, to) inside `movie` (a copy of the `moov`
 * box), walking moov > trak > mdia > minf > stbl. False when the box tree is broken or an
 * offset would no longer fit in `stco`.
 */
function patchChunkOffsets(movie: Uint8Array, patch: Patch): boolean {
  const data = view(movie);
  const walk = (start: number, end: number, depth: number): boolean => {
    if (depth > MAX_DEPTH) return false;
    let offset = start;
    while (offset + HEADER <= end) {
      let size = data.getUint32(offset);
      let headerSize = HEADER;
      if (size === 1) {
        if (offset + LARGE_HEADER > end) return false;
        size = Number(data.getBigUint64(offset + HEADER));
        headerSize = LARGE_HEADER;
      } else if (size === 0) {
        size = end - offset;
      }
      if (size < headerSize || offset + size > end) return false;
      const type = boxType(movie, offset + 4);
      const body = offset + headerSize;
      const boxEnd = offset + size;
      if (CONTAINERS.has(type) && !walk(body, boxEnd, depth + 1)) return false;
      if ((type === 'stco' || type === 'co64') && !patchTable(type, body, boxEnd)) return false;
      offset = boxEnd;
    }
    return true;
  };
  const patchTable = (type: 'stco' | 'co64', body: number, end: number): boolean => {
    if (body + 8 > end) return false;
    const count = data.getUint32(body + 4);
    const width = type === 'stco' ? 4 : 8;
    if (body + 8 + count * width > end) return false;
    for (let index = 0; index < count; index += 1) {
      const at = body + 8 + index * width;
      const value = type === 'stco' ? data.getUint32(at) : Number(data.getBigUint64(at));
      if (value < patch.from || value >= patch.to) continue;
      const moved = value + patch.shift;
      if (type === 'stco') {
        if (moved > UINT32_MAX) return false;
        data.setUint32(at, moved);
      } else {
        data.setBigUint64(at, BigInt(moved));
      }
    }
    return true;
  };
  const top = data.getUint32(0);
  const headerSize = top === 1 ? LARGE_HEADER : HEADER;
  return walk(headerSize, movie.length, 1);
}

/** Whether the top-level boxes already put the movie index first. */
function layoutOf(boxes: readonly TopBox[]): {
  readonly movie: TopBox | null;
  readonly firstMedia: TopBox | null;
  readonly isFragmented: boolean;
} {
  return {
    movie: boxes.find((box) => box.type === 'moov') ?? null,
    firstMedia: boxes.find((box) => box.type === 'mdat') ?? null,
    isFragmented: boxes.some((box) => box.type === 'moof'),
  };
}

/**
 * How to make the file fast start. Reads the top-level box headers and, when the movie box
 * comes after the media, the movie box itself.
 */
export async function planFastStart(sizeBytes: number, read: ByteReader): Promise<FastStartPlan> {
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < LARGE_HEADER) {
    return { kind: 'unsupported', reason: 'too-small' };
  }
  const boxes = await topLevelBoxes(sizeBytes, read);
  if (!boxes || boxes[0]?.type !== 'ftyp') return { kind: 'unsupported', reason: 'not-mp4' };
  const { movie, firstMedia, isFragmented } = layoutOf(boxes);
  if (isFragmented) return { kind: 'ready' };
  if (!movie || !firstMedia) return { kind: 'unsupported', reason: 'missing-boxes' };
  if (movie.start < firstMedia.start) return { kind: 'ready' };
  if (boxes.filter((box) => box.type === 'moov').length > 1) {
    return { kind: 'unsupported', reason: 'two-movies' };
  }
  const movieSize = movie.end - movie.start;
  if (movieSize > MAX_MOVIE_BOX_BYTES) return { kind: 'unsupported', reason: 'movie-too-large' };
  const original = await read(movie.start, movie.end);
  if (original.length !== movieSize) return { kind: 'unsupported', reason: 'short-read' };
  const patched = original.slice();
  // A movie box that ran "to the end of the file" (size 0) gets its real size now it doesn't.
  if (view(patched).getUint32(0) === 0) {
    if (movieSize > UINT32_MAX) return { kind: 'unsupported', reason: 'movie-too-large' };
    view(patched).setUint32(0, movieSize);
  }
  // Data between the first mdat and the movie box moves along by the movie box's size.
  const isPatched = patchChunkOffsets(patched, {
    from: firstMedia.start,
    to: movie.start,
    shift: movieSize,
  });
  if (!isPatched) return { kind: 'unsupported', reason: 'broken-movie' };
  const pieces: FastStartPiece[] = [];
  const range = (start: number, end: number) => {
    if (end > start) pieces.push({ start, end });
  };
  range(0, firstMedia.start);
  pieces.push({ bytes: patched });
  range(firstMedia.start, movie.start);
  range(movie.end, sizeBytes);
  return { kind: 'rewrite', pieces, sizeBytes };
}
