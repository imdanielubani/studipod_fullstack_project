import sharp from 'sharp';
import { processProfilePhoto, PROFILE_PHOTO_RULES } from './profile-photo';

function image(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' | 'gif' | 'tiff',
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 30, g: 90, b: 200 } },
  })
    .toFormat(format)
    .toBuffer();
}

describe('processProfilePhoto', () => {
  it.each(['jpeg', 'png', 'webp'] as const)(
    'turns a %s into a square WebP without metadata',
    async (format) => {
      const result = await processProfilePhoto(await image(800, 600, format));
      if (!result.ok) throw new Error(`rejected: ${result.problem}`);
      const output = await sharp(result.body).metadata();
      expect(result.contentType).toBe('image/webp');
      expect(output).toMatchObject({
        format: 'webp',
        width: PROFILE_PHOTO_RULES.outputSize,
        height: PROFILE_PHOTO_RULES.outputSize,
      });
      expect(output.exif).toBeUndefined();
    },
  );

  it('removes camera metadata such as GPS details', async () => {
    const withExif = await sharp(await image(400, 400, 'jpeg'))
      .withExif({ IFD0: { Make: 'PhoneCam', Model: 'X1' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const result = await processProfilePhoto(withExif);
    if (!result.ok) throw new Error('rejected');
    expect((await sharp(result.body).metadata()).exif).toBeUndefined();
  });

  it('rejects files that are not images', async () => {
    expect(await processProfilePhoto(Buffer.from('not an image at all'))).toEqual({
      ok: false,
      problem: 'NOT_AN_IMAGE',
    });
  });

  it('rejects a truncated image', async () => {
    const full = await image(600, 600, 'jpeg');
    const result = await processProfilePhoto(full.subarray(0, Math.floor(full.length / 3)));
    expect(result).toEqual({ ok: false, problem: 'NOT_AN_IMAGE' });
  });

  it.each(['gif', 'tiff'] as const)('rejects %s images', async (format) => {
    expect(await processProfilePhoto(await image(300, 300, format))).toEqual({
      ok: false,
      problem: 'UNSUPPORTED_FORMAT',
    });
  });

  it('rejects SVG, which can carry scripts', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300"/></svg>',
    );
    expect(await processProfilePhoto(svg)).toEqual({ ok: false, problem: 'UNSUPPORTED_FORMAT' });
  });

  it('rejects images smaller than the minimum', async () => {
    expect(await processProfilePhoto(await image(400, 100, 'png'))).toEqual({
      ok: false,
      problem: 'TOO_SMALL',
    });
  });
});
