import sharp from 'sharp';
import { MESSAGING_RULES, type AttachmentKind } from '../messaging/messaging.constants';

const RULES = MESSAGING_RULES.attachments;

type ImageFormat = (typeof RULES.imageFormats)[number];

const IMAGE_TYPES: Record<ImageFormat, { contentType: string; extension: string }> = {
  jpeg: { contentType: 'image/jpeg', extension: 'jpg' },
  png: { contentType: 'image/png', extension: 'png' },
  webp: { contentType: 'image/webp', extension: 'webp' },
};

const PDF = { contentType: 'application/pdf', extension: 'pdf' } as const;
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

export interface ProcessedAttachment {
  readonly kind: AttachmentKind;
  readonly body: Buffer;
  readonly contentType: string;
  /** Without the dot, matching the contents. */
  readonly extension: string;
  readonly width: number | null;
  readonly height: number | null;
}

function isImageFormat(format: string | undefined): format is ImageFormat {
  return (RULES.imageFormats as readonly string[]).includes(format ?? '');
}

/**
 * Checks a file sent in Messages from its contents (never its name or stated type) and
 * prepares it for storage, or returns null when it isn't a JPG, PNG or WebP image or a PDF.
 * Images are turned upright from their EXIF orientation, fitted inside 2560 px and saved
 * again in the same format, which removes camera details and GPS location. PDFs are kept as
 * they are.
 */
export async function processMessageAttachment(input: Buffer): Promise<ProcessedAttachment | null> {
  if (input.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)) {
    return { kind: 'pdf', body: input, ...PDF, width: null, height: null };
  }
  const options = { limitInputPixels: RULES.maxInputPixels, failOn: 'error' } as const;
  let format: string | undefined;
  try {
    format = (await sharp(input, options).metadata()).format;
  } catch {
    return null;
  }
  if (!isImageFormat(format)) return null;
  try {
    const pipeline = sharp(input, options).rotate().resize(RULES.maxImageSide, RULES.maxImageSide, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    const encoded =
      format === 'jpeg'
        ? pipeline.jpeg({ quality: RULES.imageQuality, mozjpeg: true })
        : format === 'png'
          ? pipeline.png({ compressionLevel: 9 })
          : pipeline.webp({ quality: RULES.imageQuality });
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    return {
      kind: 'image',
      body: data,
      ...IMAGE_TYPES[format],
      width: info.width,
      height: info.height,
    };
  } catch {
    // Headers parsed but the pixel data is corrupt or truncated.
    return null;
  }
}

// Control characters, and the bidirectional overrides that can disguise "gpj.exe" as "exe.jpg".
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f‪-‮⁦-⁩]/g;

/**
 * The name a file is shown and opened under: the sender's name without any folder, unsafe
 * characters or extension, then the extension that matches its contents. "photo" or
 * "document" when nothing is left.
 */
export function cleanFileName(raw: string | undefined, file: ProcessedAttachment): string {
  const base = (raw ?? '')
    .split(/[\\/]/)
    .pop()!
    .replace(UNSAFE_CHARACTERS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.[^.]*$/, '')
    .trim();
  const extension = `.${file.extension}`;
  const room = RULES.fileNameMax - extension.length;
  const fallback = file.kind === 'image' ? 'photo' : 'document';
  return `${[...(base || fallback)].slice(0, room).join('').trim() || fallback}${extension}`;
}
