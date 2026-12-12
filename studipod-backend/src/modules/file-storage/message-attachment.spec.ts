import sharp from 'sharp';
import { cleanFileName, processMessageAttachment } from './message-attachment';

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

/** A JPEG that says it was taken somewhere, rotated a quarter turn. */
function cameraPhoto(): Promise<Buffer> {
  return sharp({
    create: { width: 300, height: 200, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .withMetadata({
      orientation: 6,
      exif: { IFD0: { Make: 'PhoneMaker', Model: 'Pocket 12' }, IFD3: { GPSLatitude: '53/1' } },
    })
    .jpeg()
    .toBuffer();
}

describe('processMessageAttachment', () => {
  it.each([
    ['jpeg', 'image/jpeg', 'jpg'],
    ['png', 'image/png', 'png'],
    ['webp', 'image/webp', 'webp'],
  ] as const)('keeps a %s as it is, with its size', async (format, contentType, extension) => {
    const result = await processMessageAttachment(await image(800, 600, format));
    expect(result).toMatchObject({
      kind: 'image',
      contentType,
      extension,
      width: 800,
      height: 600,
    });
    expect((await sharp(result!.body).metadata()).format).toBe(format);
  });

  it('turns photos upright and removes camera details and location', async () => {
    const original = await sharp(await cameraPhoto()).metadata();
    expect(original.exif).toBeDefined();
    const result = await processMessageAttachment(await cameraPhoto());
    expect(result).toMatchObject({ width: 200, height: 300 });
    const output = await sharp(result!.body).metadata();
    expect(output.exif).toBeUndefined();
    expect(output.orientation).toBeUndefined();
  });

  it('fits large images inside 2560 pixels a side', async () => {
    const result = await processMessageAttachment(await image(5120, 1280, 'png'));
    expect(result).toMatchObject({ width: 2560, height: 640 });
  });

  it('keeps PDFs exactly as sent', async () => {
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const result = await processMessageAttachment(pdf);
    expect(result).toMatchObject({
      kind: 'pdf',
      contentType: 'application/pdf',
      extension: 'pdf',
      width: null,
      height: null,
    });
    expect(result!.body.equals(pdf)).toBe(true);
  });

  it('refuses anything else, whatever its name says', async () => {
    expect(await processMessageAttachment(await image(40, 40, 'gif'))).toBeNull();
    expect(await processMessageAttachment(await image(40, 40, 'tiff'))).toBeNull();
    expect(await processMessageAttachment(Buffer.from('MZ\x90\x00 not a photo'))).toBeNull();
    expect(await processMessageAttachment(Buffer.from(' %PDF-1.7 hidden'))).toBeNull();
    const truncated = (await image(400, 400, 'jpeg')).subarray(0, 200);
    expect(await processMessageAttachment(truncated)).toBeNull();
  });
});

describe('cleanFileName', () => {
  const pdf = { kind: 'pdf', extension: 'pdf' } as const;
  const jpg = { kind: 'image', extension: 'jpg' } as const;
  const as = (file: typeof pdf | typeof jpg) =>
    ({ ...file, body: Buffer.alloc(0), contentType: '', width: null, height: null }) as const;

  it('keeps the name, with the extension that matches the contents', () => {
    expect(cleanFileName('Pharmacology notes.PDF', as(pdf))).toBe('Pharmacology notes.pdf');
    expect(cleanFileName('IMG_2041.heic', as(jpg))).toBe('IMG_2041.jpg');
    expect(cleanFileName('cardio.v2.final', as(pdf))).toBe('cardio.v2.pdf');
  });

  it('drops folders, control characters and disguising direction marks', () => {
    expect(cleanFileName('C:\\Users\\me\\Desktop\\notes.pdf', as(pdf))).toBe('notes.pdf');
    expect(cleanFileName('../../etc/passwd', as(pdf))).toBe('passwd.pdf');
    expect(cleanFileName('invoice\u202Efdp.exe', as(pdf))).toBe('invoicefdp.pdf');
    expect(cleanFileName('line\nbreak\t name.pdf', as(pdf))).toBe('linebreak name.pdf');
  });

  it('falls back to photo or document, and keeps names to 120 characters', () => {
    expect(cleanFileName(undefined, as(jpg))).toBe('photo.jpg');
    expect(cleanFileName('   .pdf', as(pdf))).toBe('document.pdf');
    const long = cleanFileName(`${'a'.repeat(300)}.pdf`, as(pdf));
    expect(long).toHaveLength(120);
    expect(long.endsWith('.pdf')).toBe(true);
  });
});
