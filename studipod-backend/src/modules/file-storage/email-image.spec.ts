import sharp from 'sharp';
import { EMAIL_IMAGE_RULES, processEmailImage } from './email-image';

function image(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' | 'gif',
  channels: 3 | 4 = 3,
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels, background: { r: 30, g: 90, b: 200, alpha: 0.5 } },
  })
    .toFormat(format)
    .toBuffer();
}

describe('processEmailImage', () => {
  it('keeps a logo as a PNG with transparency, fitted inside 1200×400', async () => {
    const result = await processEmailImage(await image(3000, 600, 'webp', 4), 'logo');
    if (!result.ok) throw new Error(`rejected: ${result.problem}`);
    const output = await sharp(result.body).metadata();
    expect(result).toMatchObject({ contentType: 'image/png', extension: 'png', width: 1200 });
    expect(output).toMatchObject({ format: 'png', width: 1200, height: 240, hasAlpha: true });
    expect(output.exif).toBeUndefined();
  });

  it('never enlarges a small logo', async () => {
    const result = await processEmailImage(await image(300, 60, 'png'), 'logo');
    expect(result).toMatchObject({ ok: true, width: 300, height: 60 });
  });

  it('crops a banner to 1200×360 and saves it as JPEG', async () => {
    const result = await processEmailImage(await image(1600, 900, 'png'), 'banner');
    if (!result.ok) throw new Error(`rejected: ${result.problem}`);
    const output = await sharp(result.body).metadata();
    expect(result.contentType).toBe('image/jpeg');
    expect(output).toMatchObject({
      format: 'jpeg',
      width: EMAIL_IMAGE_RULES.banner.width,
      height: EMAIL_IMAGE_RULES.banner.height,
    });
  });

  it('refuses images that are too small, other formats and non-images', async () => {
    expect(await processEmailImage(await image(100, 40, 'png'), 'logo')).toEqual({
      ok: false,
      problem: 'TOO_SMALL',
    });
    expect(await processEmailImage(await image(800, 150, 'png'), 'banner')).toEqual({
      ok: false,
      problem: 'TOO_SMALL',
    });
    expect(await processEmailImage(await image(800, 400, 'gif'), 'banner')).toEqual({
      ok: false,
      problem: 'UNSUPPORTED_FORMAT',
    });
    expect(await processEmailImage(Buffer.from('not an image'), 'logo')).toEqual({
      ok: false,
      problem: 'NOT_AN_IMAGE',
    });
  });
});
