import { checkFeedVideo, movieSeconds, type CheckedFeedVideo } from './feed-media';

/** Reads bytes `start` to `end` (inclusive) of a stored file; fewer at its end. */
export type ByteRangeReader = (start: number, end: number) => Promise<Buffer>;

/** Read first: holds the `ftyp` box and, in a "fast start" file, the movie header too. */
const HEAD_BYTES = 64 * 1024;
/** The movie header is the first box inside `moov`, so its start is all we need. */
const MOVIE_BOX_BYTES = 256 * 1024;
/** Real files have a handful of top-level boxes; more means a broken or hostile file. */
const MAX_TOP_LEVEL_BOXES = 64;
const BOX_HEADER = 8;
const LARGE_BOX_HEADER = 16;

/**
 * The same check as checkFeedVideo for a video already in storage, without downloading it:
 * the first 64 KB give the type, then the top-level boxes are walked by their headers to the
 * `moov` box, whose start holds the length. Usually 1 to 3 small ranged reads, wherever the
 * movie box sits (phones often write it after the video data). Null for anything that isn't
 * an MP4 or QuickTime movie.
 */
export async function probeFeedVideo(
  sizeBytes: number,
  read: ByteRangeReader,
): Promise<CheckedFeedVideo | null> {
  if (sizeBytes < 12) return null;
  const head = await read(0, Math.min(sizeBytes, HEAD_BYTES) - 1);
  const video = checkFeedVideo(head);
  if (!video) return null;
  const movie = await findMovieBox(sizeBytes, head, read);
  const seconds = movie ? movieSeconds(movie) : null;
  return { ...video, durationSeconds: seconds ?? video.durationSeconds };
}

async function findMovieBox(
  sizeBytes: number,
  head: Buffer,
  read: ByteRangeReader,
): Promise<Buffer | null> {
  const slice = (start: number, end: number): Promise<Buffer> =>
    end <= head.length ? Promise.resolve(head.subarray(start, end)) : read(start, end - 1);
  let offset = 0;
  for (let box = 0; box < MAX_TOP_LEVEL_BOXES && offset + BOX_HEADER <= sizeBytes; box += 1) {
    const header = await slice(offset, Math.min(sizeBytes, offset + LARGE_BOX_HEADER));
    if (header.length < BOX_HEADER) return null;
    const type = header.toString('ascii', 4, 8);
    let boxSize = header.readUInt32BE(0);
    let headerSize = BOX_HEADER;
    if (boxSize === 1) {
      if (header.length < LARGE_BOX_HEADER) return null;
      boxSize = Number(header.readBigUInt64BE(8));
      headerSize = LARGE_BOX_HEADER;
    } else if (boxSize === 0) {
      boxSize = sizeBytes - offset;
    }
    if (boxSize < headerSize) return null;
    if (type === 'moov') {
      return slice(offset, Math.min(sizeBytes, offset + boxSize, offset + MOVIE_BOX_BYTES));
    }
    offset += boxSize;
  }
  return null;
}
