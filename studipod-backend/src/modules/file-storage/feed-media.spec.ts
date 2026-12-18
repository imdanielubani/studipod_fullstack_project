import sharp from 'sharp';
import {
  checkFeedVideo,
  feedFileName,
  movieSeconds,
  posterContentType,
  processFeedPhoto,
} from './feed-media';

/** The smallest file with an `ftyp` box and a movie header of `seconds`. */
function clip(seconds: number, brand = 'isom', version: 0 | 1 = 0): Buffer {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write('ftyp', 4, 'ascii');
  ftyp.write(brand, 8, 'ascii');
  const body = Buffer.alloc(version === 1 ? 32 : 20);
  body[0] = version;
  if (version === 1) {
    body.writeUInt32BE(1000, 20);
    body.writeBigUInt64BE(BigInt(seconds * 1000), 24);
  } else {
    body.writeUInt32BE(600, 12);
    body.writeUInt32BE(seconds * 600, 16);
  }
  const mvhd = Buffer.concat([Buffer.alloc(8), body]);
  mvhd.writeUInt32BE(mvhd.length, 0);
  mvhd.write('mvhd', 4, 'ascii');
  const moov = Buffer.concat([Buffer.alloc(8), mvhd]);
  moov.writeUInt32BE(moov.length, 0);
  moov.write('moov', 4, 'ascii');
  return Buffer.concat([ftyp, moov]);
}

describe('checkFeedVideo', () => {
  it('reads an MP4 and its length from the movie header', () => {
    expect(checkFeedVideo(clip(42))).toEqual({
      contentType: 'video/mp4',
      extension: 'mp4',
      durationSeconds: 42,
    });
  });

  it('knows a QuickTime movie by its brand', () => {
    expect(checkFeedVideo(clip(5, 'qt  '))).toMatchObject({
      contentType: 'video/quicktime',
      extension: 'mov',
    });
  });

  it('reads version 1 movie headers', () => {
    expect(movieSeconds(clip(90, 'isom', 1))).toBe(90);
  });

  it('rounds part of a second up', () => {
    const file = clip(1);
    // 1.5 seconds at a timescale of 600.
    file.writeUInt32BE(900, file.indexOf('mvhd') + 4 + 16);
    expect(movieSeconds(file)).toBe(2);
  });

  it('turns away anything that is not a movie', async () => {
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();
    expect(checkFeedVideo(png)).toBeNull();
    expect(checkFeedVideo(Buffer.from('short'))).toBeNull();
  });

  it('keeps a movie without a readable header, with no length', () => {
    expect(checkFeedVideo(clip(3).subarray(0, 20))).toMatchObject({ durationSeconds: null });
  });
});

describe('processFeedPhoto', () => {
  it('fits large photos inside the longest side and keeps the format', async () => {
    const big = await sharp({
      create: { width: 3000, height: 1500, channels: 3, background: { r: 9, g: 9, b: 9 } },
    })
      .jpeg()
      .toBuffer();
    const photo = await processFeedPhoto(big);
    expect(photo).toMatchObject({ contentType: 'image/jpeg', width: 2160, height: 1080 });
  });

  it('returns null for files that are not photos', async () => {
    expect(await processFeedPhoto(Buffer.from('%PDF-1.4'))).toBeNull();
  });
});

describe('feedFileName', () => {
  it('keeps the name without folders and with the real extension', () => {
    expect(feedFileName('C:\\Users\\me\\notes.png', 'jpg', 'photo')).toBe('notes.jpg');
  });

  it('falls back when nothing is left', () => {
    expect(feedFileName('\u202e', 'mp4', 'video')).toBe('video.mp4');
    expect(feedFileName(undefined, 'mp4', 'video')).toBe('video.mp4');
  });
});

describe('posterContentType', () => {
  it('reads the type from the stored extension', () => {
    expect(posterContentType('feed/u/a-cover.png')).toBe('image/png');
    expect(posterContentType('feed/u/a-cover.webp')).toBe('image/webp');
    expect(posterContentType('feed/u/a-cover.jpg')).toBe('image/jpeg');
  });
});
