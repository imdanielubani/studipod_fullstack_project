import sharp from 'sharp';
import { FEED_CANDIDATE_RULES as RULES } from '../feed/feed.constants';

type ImageFormat = (typeof RULES.imageFormats)[number];

const IMAGE_TYPES: Record<ImageFormat, { contentType: string; extension: string }> = {
  jpeg: { contentType: 'image/jpeg', extension: 'jpg' },
  png: { contentType: 'image/png', extension: 'png' },
  webp: { contentType: 'image/webp', extension: 'webp' },
};

export interface ProcessedFeedPhoto {
  readonly body: Buffer;
  readonly contentType: string;
  readonly extension: string;
  readonly width: number;
  readonly height: number;
}

export interface CheckedFeedVideo {
  readonly contentType: 'video/mp4' | 'video/quicktime';
  readonly extension: 'mp4' | 'mov';
  /** Read from the file's movie header; null when it has none we can read. */
  readonly durationSeconds: number | null;
}

const isImageFormat = (format: string | undefined): format is ImageFormat =>
  (RULES.imageFormats as readonly string[]).includes(format ?? '');

/**
 * A photo for the feed, checked from its contents: JPG, PNG or WebP, turned upright, fitted
 * inside `maxSide` and saved again, which drops camera details and GPS location. Null when it
 * isn't one of those or can't be read.
 */
export async function processFeedPhoto(
  input: Buffer,
  maxSide: number = RULES.maxImageSide,
): Promise<ProcessedFeedPhoto | null> {
  const options = { limitInputPixels: RULES.maxInputPixels, failOn: 'error' } as const;
  let format: string | undefined;
  try {
    format = (await sharp(input, options).metadata()).format;
  } catch {
    return null;
  }
  if (!isImageFormat(format)) return null;
  try {
    const pipeline = sharp(input, options)
      .rotate()
      .resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true });
    const encoded =
      format === 'jpeg'
        ? pipeline.jpeg({ quality: RULES.imageQuality, mozjpeg: true })
        : format === 'png'
          ? pipeline.png({ compressionLevel: 9 })
          : pipeline.webp({ quality: RULES.imageQuality });
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    return { body: data, ...IMAGE_TYPES[format], width: info.width, height: info.height };
  } catch {
    return null;
  }
}

const FTYP = Buffer.from('ftyp', 'ascii');
const MVHD = Buffer.from('mvhd', 'ascii');

/**
 * An MP4 or QuickTime video, checked from its contents (the `ftyp` box), with its length
 * from the movie header (`mvhd`). Null for anything else. Videos are stored as they are.
 */
export function checkFeedVideo(input: Buffer): CheckedFeedVideo | null {
  if (input.length < 12 || !input.subarray(4, 8).equals(FTYP)) return null;
  const brand = input.subarray(8, 12).toString('ascii');
  const isQuickTime = brand === 'qt  ';
  return {
    contentType: isQuickTime ? 'video/quicktime' : 'video/mp4',
    extension: isQuickTime ? 'mov' : 'mp4',
    durationSeconds: movieSeconds(input),
  };
}

/** The length in the first `mvhd` box, rounded up to whole seconds. */
export function movieSeconds(input: Buffer): number | null {
  const at = input.indexOf(MVHD);
  if (at < 4) return null;
  const body = at + 4;
  const version = input[body];
  try {
    if (version === 1) {
      const timescale = input.readUInt32BE(body + 4 + 16);
      const duration = Number(input.readBigUInt64BE(body + 4 + 20));
      return timescale > 0 ? Math.ceil(duration / timescale) : null;
    }
    const timescale = input.readUInt32BE(body + 4 + 8);
    const duration = input.readUInt32BE(body + 4 + 12);
    return timescale > 0 ? Math.ceil(duration / timescale) : null;
  } catch {
    return null;
  }
}

// Control characters, and the bidirectional overrides that can disguise "gpj.exe" as "exe.jpg".
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f‪-‮⁦-⁩]/g;

/** The name kept for an upload: no folders or unsafe characters, the right extension. */
export function feedFileName(raw: string | undefined, extension: string, fallback: string): string {
  const base = (raw ?? '')
    .split(/[\\/]/)
    .pop()!
    .replace(UNSAFE_CHARACTERS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.[^.]*$/, '')
    .trim();
  const suffix = `.${extension}`;
  const room = RULES.fileNameMax - suffix.length;
  return `${[...(base || fallback)].slice(0, room).join('').trim() || fallback}${suffix}`;
}

/** The image type of a stored cover still, from the extension its key was saved with. */
export function posterContentType(key: string): string {
  if (key.endsWith('.png')) return 'image/png';
  if (key.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}
