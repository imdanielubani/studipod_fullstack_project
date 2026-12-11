import sharp from 'sharp';

/** Logo and banner rules for emails. The dashboard checks the same limits before uploading. */
export const EMAIL_IMAGE_RULES = {
  maxBytes: 5 * 1024 * 1024,
  /** Formats accepted, as detected from the file contents (never from its name or type). */
  acceptedFormats: ['jpeg', 'png', 'webp'] as const,
  maxInputPixels: 25_000_000,
  logo: { minWidth: 120, minHeight: 20, maxWidth: 1200, maxHeight: 400 },
  /** Shown 600×180 in emails; stored at twice that for sharp screens. */
  banner: { minWidth: 600, minHeight: 180, width: 1200, height: 360 },
} as const;

export type EmailImageKind = 'logo' | 'banner';
export type EmailImageProblem = 'NOT_AN_IMAGE' | 'UNSUPPORTED_FORMAT' | 'TOO_SMALL';

export type ProcessedEmailImage =
  | {
      readonly ok: true;
      readonly body: Buffer;
      readonly contentType: string;
      readonly extension: 'png' | 'jpg';
      readonly width: number;
      readonly height: number;
    }
  | { readonly ok: false; readonly problem: EmailImageProblem };

type AcceptedFormat = (typeof EMAIL_IMAGE_RULES.acceptedFormats)[number];

function isAccepted(format: string | undefined): format is AcceptedFormat {
  return EMAIL_IMAGE_RULES.acceptedFormats.includes(format as AcceptedFormat);
}

/**
 * Checks an uploaded logo or banner and re-encodes it for email clients, which
 * don't all show WebP: a logo becomes a PNG (transparency kept) no larger than
 * 1200×400; a banner is centre-cropped to 1200×360 and saved as JPEG. Metadata
 * (camera details, location) is removed.
 */
export async function processEmailImage(
  input: Buffer,
  kind: EmailImageKind,
): Promise<ProcessedEmailImage> {
  const options = { limitInputPixels: EMAIL_IMAGE_RULES.maxInputPixels, failOn: 'error' } as const;
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(input, options).metadata();
  } catch {
    return { ok: false, problem: 'NOT_AN_IMAGE' };
  }
  if (!isAccepted(metadata.format)) return { ok: false, problem: 'UNSUPPORTED_FORMAT' };

  const swapsSides = (metadata.orientation ?? 1) >= 5;
  const width = (swapsSides ? metadata.height : metadata.width) ?? 0;
  const height = (swapsSides ? metadata.width : metadata.height) ?? 0;
  const rules = EMAIL_IMAGE_RULES[kind];
  if (width < rules.minWidth || height < rules.minHeight)
    return { ok: false, problem: 'TOO_SMALL' };

  try {
    if (kind === 'banner') {
      const { banner } = EMAIL_IMAGE_RULES;
      const body = await sharp(input, options)
        .rotate()
        .resize(banner.width, banner.height, { fit: 'cover', position: 'centre' })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer();
      return {
        ok: true,
        body,
        contentType: 'image/jpeg',
        extension: 'jpg',
        width: banner.width,
        height: banner.height,
      };
    }
    const { logo } = EMAIL_IMAGE_RULES;
    const { data, info } = await sharp(input, options)
      .rotate()
      .resize(logo.maxWidth, logo.maxHeight, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
    return {
      ok: true,
      body: data,
      contentType: 'image/png',
      extension: 'png',
      width: info.width,
      height: info.height,
    };
  } catch {
    // Headers parsed but the pixel data is corrupt or truncated.
    return { ok: false, problem: 'NOT_AN_IMAGE' };
  }
}
