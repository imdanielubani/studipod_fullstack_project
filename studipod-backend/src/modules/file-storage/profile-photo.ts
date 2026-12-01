import sharp from 'sharp';

/** Profile photo rules. The dashboard checks the same limits before uploading. */
export const PROFILE_PHOTO_RULES = {
  maxBytes: 5 * 1024 * 1024,
  /** Formats accepted, as detected from the file contents (never from its name or type). */
  acceptedFormats: ['jpeg', 'png', 'webp'] as const,
  /** Shortest side, in pixels; smaller images look blurry in the 96px circle. */
  minDimension: 128,
  /**
   * Refuses decompression bombs before decoding. 25 megapixels covers a 24 MP
   * camera photo; a highly compressible PNG under 5 MB could otherwise decode
   * to hundreds of megabytes.
   */
  maxInputPixels: 25_000_000,
  /** Stored as a square WebP of this size, which covers 96px avatars on 4x screens. */
  outputSize: 512,
  outputQuality: 82,
  contentType: 'image/webp',
} as const;

export type ProfilePhotoProblem = 'NOT_AN_IMAGE' | 'UNSUPPORTED_FORMAT' | 'TOO_SMALL';

export type ProcessedPhoto =
  | { readonly ok: true; readonly body: Buffer; readonly contentType: string }
  | { readonly ok: false; readonly problem: ProfilePhotoProblem };

type AcceptedFormat = (typeof PROFILE_PHOTO_RULES.acceptedFormats)[number];

function isAccepted(format: string | undefined): format is AcceptedFormat {
  return PROFILE_PHOTO_RULES.acceptedFormats.includes(format as AcceptedFormat);
}

/**
 * Checks an uploaded photo and re-encodes it: rotated upright from its EXIF
 * orientation, cropped to a centred square, resized, and saved as WebP. The
 * output carries no metadata, so camera details and GPS location are removed.
 */
export async function processProfilePhoto(input: Buffer): Promise<ProcessedPhoto> {
  const options = {
    limitInputPixels: PROFILE_PHOTO_RULES.maxInputPixels,
    failOn: 'error',
  } as const;
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(input, options).metadata();
  } catch {
    return { ok: false, problem: 'NOT_AN_IMAGE' };
  }
  if (!isAccepted(metadata.format)) return { ok: false, problem: 'UNSUPPORTED_FORMAT' };

  const { width = 0, height = 0 } = metadata;
  const swapsSides = (metadata.orientation ?? 1) >= 5;
  const shortest = Math.min(swapsSides ? height : width, swapsSides ? width : height);
  if (shortest < PROFILE_PHOTO_RULES.minDimension) return { ok: false, problem: 'TOO_SMALL' };

  try {
    const body = await sharp(input, options)
      .rotate()
      .resize(PROFILE_PHOTO_RULES.outputSize, PROFILE_PHOTO_RULES.outputSize, {
        fit: 'cover',
        // Centre crop: matches the round preview the dashboard shows before upload.
        position: 'centre',
      })
      .webp({ quality: PROFILE_PHOTO_RULES.outputQuality })
      .toBuffer();
    return { ok: true, body, contentType: PROFILE_PHOTO_RULES.contentType };
  } catch {
    // Headers parsed but the pixel data is corrupt or truncated.
    return { ok: false, problem: 'NOT_AN_IMAGE' };
  }
}
