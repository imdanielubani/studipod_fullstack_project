/**
 * Drawing a photo smaller, shared by the page and the worker (photo-shrink.worker.ts).
 * No React, no DOM beyond createImageBitmap and a canvas.
 */

export type ShrinkRequest = {
  /** The longest side after shrinking, in pixels. Photos are never made larger. */
  maxSide: number;
  /** The type to save as: image/jpeg or image/webp. */
  type: string;
  /** 0 to 1. */
  quality: number;
};

/** A canvas that can save itself: OffscreenCanvas, or an adapted <canvas>. */
export type SavingCanvas = {
  getContext: (kind: '2d') => {
    drawImage: (image: ImageBitmap, x: number, y: number, w: number, h: number) => void;
    imageSmoothingQuality?: ImageSmoothingQuality;
  } | null;
  save: (type: string, quality: number) => Promise<Blob | null>;
};

/** The size that fits inside `maxSide` a side, keeping the shape; never larger. */
export function fitInside(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * What a photo is saved as: JPEG stays JPEG, WebP stays WebP, PNG becomes WebP (which keeps
 * see-through parts). Null for anything else, which is sent as it is.
 */
export function outputTypeFor(type: string): string | null {
  if (type === 'image/jpeg') return 'image/jpeg';
  if (type === 'image/webp' || type === 'image/png') return 'image/webp';
  return null;
}

/**
 * Decodes the photo upright (camera rotation applied), draws it to fit `maxSide` and saves
 * it. Null when it can't be read or the browser can't save that type.
 */
export async function drawSmaller(
  source: Blob,
  request: ShrinkRequest,
  makeCanvas: (width: number, height: number) => SavingCanvas,
): Promise<Blob | null> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const size = fitInside(bitmap.width, bitmap.height, request.maxSide);
    const canvas = makeCanvas(size.width, size.height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const saved = await canvas.save(request.type, request.quality);
    // Browsers that can't save the type quietly save a PNG instead: not smaller, not wanted.
    return saved && saved.type === request.type ? saved : null;
  } finally {
    bitmap.close();
  }
}

/** An OffscreenCanvas as a SavingCanvas (worker and modern browsers). */
export function offscreenCanvas(width: number, height: number): SavingCanvas {
  const canvas = new OffscreenCanvas(width, height);
  return {
    getContext: () => canvas.getContext('2d'),
    save: (type, quality) => canvas.convertToBlob({ type, quality }),
  };
}
