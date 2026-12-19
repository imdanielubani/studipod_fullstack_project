import {
  buildStoredFastStart,
  fastStartBuffer,
  fastStartKey,
  planStoredFastStart,
} from './feed-video-fast-start';
import { planFastStart, type FastStartPlan } from './mp4-fast-start';

function box(type: string, ...children: Buffer[]): Buffer {
  const body = Buffer.concat(children);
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

function table(type: 'stco' | 'co64', offsets: readonly number[]): Buffer {
  const width = type === 'stco' ? 4 : 8;
  const body = Buffer.alloc(8 + offsets.length * width);
  body.writeUInt32BE(offsets.length, 4);
  offsets.forEach((offset, index) => {
    if (type === 'stco') body.writeUInt32BE(offset, 8 + index * 4);
    else body.writeBigUInt64BE(BigInt(offset), 8 + index * 8);
  });
  return box(type, body);
}

const track = (type: 'stco' | 'co64', offsets: readonly number[]) =>
  box(
    'trak',
    box('tkhd', Buffer.alloc(84)),
    box('mdia', box('mdhd', Buffer.alloc(24)), box('minf', box('stbl', table(type, offsets)))),
  );

const FTYP = box('ftyp', Buffer.from('isom\0\0\0\0isomavc1', 'latin1'));

/** ftyp, mdat (video and audio chunks), moov last: how phones write. */
function phoneClip(type: 'stco' | 'co64' = 'stco', large = false) {
  const chunks = ['VIDEO-A', 'AUDIO-A', 'VIDEO-B', 'AUDIO-B'].map((text) => Buffer.from(text));
  const header = large ? 16 : 8;
  const offsets: number[] = [];
  let at = FTYP.length + header;
  for (const chunk of chunks) {
    offsets.push(at);
    at += chunk.length;
  }
  const media = large ? largeBox('mdat', Buffer.concat(chunks)) : box('mdat', ...chunks);
  const movie = box(
    'moov',
    box('mvhd', Buffer.alloc(100)),
    track(type, [offsets[0]!, offsets[2]!]),
    track(type, [offsets[1]!, offsets[3]!]),
  );
  return { file: Buffer.concat([FTYP, media, movie]), movie };
}

/** Reads like ObjectStorage (inclusive end), counting what was asked for. */
function storageReader(file: Buffer) {
  const read = Object.assign(
    (start: number, end: number) => {
      const part = file.subarray(start, end + 1);
      read.bytes += part.length;
      return Promise.resolve(Buffer.from(part));
    },
    { bytes: 0 },
  );
  return read;
}

function topLevel(file: Buffer): string[] {
  const types: string[] = [];
  for (let at = 0; at + 8 <= file.length;) {
    types.push(file.toString('ascii', at + 4, at + 8));
    const size = file.readUInt32BE(at);
    at += size === 1 ? Number(file.readBigUInt64BE(at + 8)) : size || file.length - at;
  }
  return types;
}

/** Every chunk offset in the file's tracks, read back with the bytes each points at. */
function chunksOf(file: Buffer): string[] {
  const found: string[] = [];
  const walk = (start: number, end: number) => {
    for (let at = start; at + 8 <= end;) {
      const size = file.readUInt32BE(at) || end - at;
      const type = file.toString('ascii', at + 4, at + 8);
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) walk(at + 8, at + size);
      if (type === 'stco' || type === 'co64') {
        const count = file.readUInt32BE(at + 12);
        for (let index = 0; index < count; index += 1) {
          const offset =
            type === 'stco'
              ? file.readUInt32BE(at + 16 + index * 4)
              : Number(file.readBigUInt64BE(at + 16 + index * 8));
          found.push(file.toString('ascii', offset, offset + 7));
        }
      }
      at += size === 1 ? Number(file.readBigUInt64BE(at + 8)) : size;
    }
  };
  walk(0, file.length);
  return found;
}

const ORDER = ['VIDEO-A', 'VIDEO-B', 'AUDIO-A', 'AUDIO-B'];

describe('planFastStart', () => {
  it.each([
    ['stco', false],
    ['co64', false],
    ['stco', true],
  ] as const)(
    'moves moov in front of mdat with %s offsets (64-bit mdat: %s)',
    async (type, large) => {
      const { file } = phoneClip(type, large);
      expect(chunksOf(file)).toEqual(ORDER);
      const out = await fastStartBuffer(file);
      expect(topLevel(file)).toEqual(['ftyp', 'mdat', 'moov']);
      expect(topLevel(out)).toEqual(['ftyp', 'moov', 'mdat']);
      expect(out.length).toBe(file.length);
      expect(chunksOf(out)).toEqual(ORDER);
    },
  );

  it('reads only box headers and the movie box', async () => {
    const { file, movie } = phoneClip();
    const read = storageReader(file);
    const plan = await planStoredFastStart(file.length, read);
    expect(plan.kind).toBe('rewrite');
    expect(read.bytes).toBeLessThanOrEqual(movie.length + 3 * 16);
  });

  it('says ready for a fast-start or fragmented file', async () => {
    const { file } = phoneClip();
    const out = await fastStartBuffer(file);
    expect(await planStoredFastStart(out.length, storageReader(out))).toEqual({ kind: 'ready' });
    expect(await fastStartBuffer(out)).toBe(out);
    const fragmented = Buffer.concat([
      FTYP,
      box('moov', box('mvhd', Buffer.alloc(100))),
      box('moof', Buffer.alloc(8)),
      box('mdat', Buffer.alloc(8)),
    ]);
    expect(await planStoredFastStart(fragmented.length, storageReader(fragmented))).toEqual({
      kind: 'ready',
    });
  });

  it('gives a movie box that ran to the end of the file its real size', async () => {
    const media = box('mdat', Buffer.from('CHUNK-1'));
    const movie = box('moov', track('stco', [FTYP.length + 8]));
    movie.writeUInt32BE(0, 0);
    const file = Buffer.concat([FTYP, media, movie]);
    const out = await fastStartBuffer(file);
    expect(topLevel(out)).toEqual(['ftyp', 'moov', 'mdat']);
    expect(out.readUInt32BE(FTYP.length)).toBe(movie.length);
    expect(chunksOf(out)).toEqual(['CHUNK-1']);
  });

  it('leaves alone what it cannot rewrite safely', async () => {
    const plain = Buffer.from('not a video, only some words of text');
    expect(await fastStartBuffer(plain)).toBe(plain);
    const noMovie = Buffer.concat([FTYP, box('mdat', Buffer.alloc(16))]);
    expect(
      await planFastStart(noMovie.length, (s, e) => Promise.resolve(noMovie.subarray(s, e))),
    ).toMatchObject({ kind: 'unsupported', reason: 'missing-boxes' });
    const { file } = phoneClip();
    const cut = file.subarray(0, file.length - 4);
    expect((await planStoredFastStart(cut.length, storageReader(cut))).kind).toBe('unsupported');
    // A chunk table claiming more entries than it holds.
    const broken = Buffer.from(file);
    const stco = broken.indexOf('stco', FTYP.length);
    broken.writeUInt32BE(1000, stco + 8);
    expect(await planStoredFastStart(broken.length, storageReader(broken))).toMatchObject({
      kind: 'unsupported',
      reason: 'broken-movie',
    });
  });
});

describe('buildStoredFastStart', () => {
  it('copies a large video in pieces into one file the same size', async () => {
    const big = Buffer.alloc(9 * 1024 * 1024, 7);
    const offset = FTYP.length + 8;
    big.write('VIDEO-A', 0);
    const movie = box('moov', track('stco', [offset]));
    const file = Buffer.concat([FTYP, box('mdat', big), movie]);
    const read = storageReader(file);
    const plan = (await planStoredFastStart(file.length, read)) as Extract<
      FastStartPlan,
      { kind: 'rewrite' }
    >;
    const out = await buildStoredFastStart(plan, read);
    expect(out.length).toBe(file.length);
    expect(chunksOf(out)).toEqual(['VIDEO-A']);
    expect(out.equals(await fastStartBuffer(file))).toBe(true);
  });

  it('fails rather than store a short file', async () => {
    const { file } = phoneClip();
    const plan = (await planStoredFastStart(file.length, storageReader(file))) as Extract<
      FastStartPlan,
      { kind: 'rewrite' }
    >;
    await expect(
      buildStoredFastStart(plan, () => Promise.resolve(Buffer.alloc(0))),
    ).rejects.toThrow('Short read');
  });
});

describe('fastStartKey', () => {
  it('puts the copy next to the original', () => {
    expect(fastStartKey('feed/u1/abc.mp4')).toBe('feed/u1/abc-faststart.mp4');
    expect(fastStartKey('feed/u1/abc.mov')).toBe('feed/u1/abc-faststart.mov');
    expect(fastStartKey('feed/u1.x/abc')).toBe('feed/u1.x/abc-faststart');
  });
});
