import { probeFeedVideo, type ByteRangeReader } from './feed-video-probe';

function box(type: string, body: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8, 0);
  header.write(type, 4, 'ascii');
  return Buffer.concat([header, body]);
}

/** A box with a 64-bit size, as cameras write for large video data. */
function largeBox(type: string, body: Buffer): Buffer {
  const header = Buffer.alloc(16);
  header.writeUInt32BE(1, 0);
  header.write(type, 4, 'ascii');
  header.writeBigUInt64BE(BigInt(body.length + 16), 8);
  return Buffer.concat([header, body]);
}

const ftyp = (brand = 'isom') => box('ftyp', Buffer.from(`${brand}\0\0\0\0`, 'latin1'));

function moov(seconds: number): Buffer {
  const mvhd = Buffer.alloc(20);
  mvhd.writeUInt32BE(600, 12);
  mvhd.writeUInt32BE(seconds * 600, 16);
  return box('moov', box('mvhd', mvhd));
}

/** Reads from a buffer like storage does, counting the bytes asked for. */
function reader(file: Buffer): ByteRangeReader & { bytes: number; calls: number } {
  const read = Object.assign(
    (start: number, end: number) => {
      read.calls += 1;
      const part = file.subarray(start, end + 1);
      read.bytes += part.length;
      return Promise.resolve(Buffer.from(part));
    },
    { bytes: 0, calls: 0 },
  );
  return read;
}

describe('probeFeedVideo', () => {
  it('reads a fast-start MP4 from its first bytes', async () => {
    const file = Buffer.concat([ftyp(), moov(42), box('mdat', Buffer.alloc(1024))]);
    const read = reader(file);
    await expect(probeFeedVideo(file.length, read)).resolves.toEqual({
      contentType: 'video/mp4',
      extension: 'mp4',
      durationSeconds: 42,
    });
    expect(read.calls).toBe(1);
  });

  it('finds the movie box after the video data without reading the video', async () => {
    const mdat = Buffer.alloc(3 * 1024 * 1024, 7);
    // A stray "mvhd" in the video data must not be mistaken for the header.
    mdat.write('mvhd', 100, 'ascii');
    const file = Buffer.concat([ftyp('qt  '), box('mdat', mdat), moov(75)]);
    const read = reader(file);
    await expect(probeFeedVideo(file.length, read)).resolves.toEqual({
      contentType: 'video/quicktime',
      extension: 'mov',
      durationSeconds: 75,
    });
    expect(read.bytes).toBeLessThan(100 * 1024);
  });

  it('follows boxes with 64-bit sizes and boxes that run to the end', async () => {
    const file = Buffer.concat([ftyp(), largeBox('mdat', Buffer.alloc(70 * 1024)), moov(600)]);
    await expect(probeFeedVideo(file.length, reader(file))).resolves.toMatchObject({
      durationSeconds: 600,
    });
    const toEnd = Buffer.concat([ftyp(), box('free', Buffer.alloc(4)), moov(9)]);
    toEnd.writeUInt32BE(0, ftyp().length + box('free', Buffer.alloc(4)).length);
    await expect(probeFeedVideo(toEnd.length, reader(toEnd))).resolves.toMatchObject({
      durationSeconds: 9,
    });
  });

  it('keeps a movie whose length it cannot find, with no length', async () => {
    const noMovie = Buffer.concat([ftyp(), box('mdat', Buffer.alloc(100))]);
    await expect(probeFeedVideo(noMovie.length, reader(noMovie))).resolves.toMatchObject({
      durationSeconds: null,
    });
    const broken = Buffer.concat([ftyp(), Buffer.from([0, 0, 0, 3, 0x61, 0x62, 0x63, 0x64])]);
    await expect(probeFeedVideo(broken.length, reader(broken))).resolves.toMatchObject({
      durationSeconds: null,
    });
    const truncatedLarge = Buffer.concat([ftyp(), Buffer.from([0, 0, 0, 1, 0x6d, 0x64])]);
    await expect(
      probeFeedVideo(truncatedLarge.length + 2, reader(truncatedLarge)),
    ).resolves.toMatchObject({ durationSeconds: null });
  });

  it('turns away files that are not movies', async () => {
    const text = Buffer.from('this is not a video file at all');
    await expect(probeFeedVideo(text.length, reader(text))).resolves.toBeNull();
    await expect(probeFeedVideo(4, reader(Buffer.from('tiny')))).resolves.toBeNull();
  });
});
