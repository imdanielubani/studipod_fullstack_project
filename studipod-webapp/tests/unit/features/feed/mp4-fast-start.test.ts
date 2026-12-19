import { describe, expect, it } from 'vitest';

import { planFastStart } from '@/features/feed/lib/mp4-fast-start';

import {
  FTYP,
  box,
  chunkOffsets,
  concat,
  movie,
  openBox,
  phoneRecording,
  readerOf,
  stitch,
} from './mp4-fixture';

const bytesAt = (file: Uint8Array, offset: number, length: number) =>
  new TextDecoder().decode(file.subarray(offset, offset + length));

async function rewrite(file: Uint8Array) {
  const plan = await planFastStart(file.length, readerOf(file));
  if (plan.kind !== 'rewrite') throw new Error(`expected a rewrite, got ${plan.kind}`);
  return { plan, out: stitch(file, plan.pieces) };
}

function topLevel(file: Uint8Array): string[] {
  const types: string[] = [];
  const data = new DataView(file.buffer, file.byteOffset, file.byteLength);
  for (let at = 0; at + 8 <= file.length;) {
    types.push(bytesAt(file, at + 4, 4));
    at += data.getUint32(at) || file.length - at;
  }
  return types;
}

describe('Fast start: moving moov in front of the media', () => {
  it.each(['stco', 'co64'] as const)(
    'moves moov before mdat and keeps every %s offset on its chunk',
    async (table) => {
      const { file, chunks } = phoneRecording(table);
      const { plan, out } = await rewrite(file);
      expect(topLevel(file)).toEqual(['ftyp', 'free', 'mdat', 'moov']);
      expect(topLevel(out)).toEqual(['ftyp', 'free', 'moov', 'mdat']);
      expect(out.length).toBe(file.length);
      expect(plan.sizeBytes).toBe(file.length);
      const offsets = chunkOffsets(out);
      // Track one: video chunks; track two: audio chunks.
      expect(offsets.map((offset) => bytesAt(out, offset, chunks[0]!.length))).toEqual([
        'VIDEO-ONE',
        'VIDEO-TWO',
        'AUDIO-ONE',
        'AUDIO-TWO',
      ]);
      expect(offsets.every((offset, index) => offset > chunkOffsets(file)[index]!)).toBe(true);
    },
  );

  it('patches nested tracks and leaves the original untouched', async () => {
    const { file } = phoneRecording('stco');
    const before = file.slice();
    await rewrite(file);
    expect(file).toEqual(before);
  });

  it('describes the media as ranges of the original, reading only headers and moov', async () => {
    const { file, moov } = phoneRecording();
    const calls: Array<[number, number]> = [];
    const plan = await planFastStart(file.length, readerOf(file, calls));
    expect(plan.kind).toBe('rewrite');
    const read = calls.reduce((sum, [start, end]) => sum + Math.min(end, file.length) - start, 0);
    expect(read).toBeLessThan(moov.length + 4 * 16 + 1);
    if (plan.kind !== 'rewrite') return;
    expect(plan.pieces.filter((piece) => 'bytes' in piece)).toHaveLength(1);
  });

  it('says ready when moov already comes first, or the file is fragmented', async () => {
    const { file } = phoneRecording();
    const { out } = await rewrite(file);
    expect(await planFastStart(out.length, readerOf(out))).toEqual({ kind: 'ready' });
    const fragmented = concat([
      FTYP,
      box('moov', box('mvhd', new Uint8Array(100))),
      box('moof', new Uint8Array(8)),
      box('mdat', new Uint8Array(8)),
    ]);
    expect(await planFastStart(fragmented.length, readerOf(fragmented))).toEqual({
      kind: 'ready',
    });
  });

  it('gives a moov that ran to the end of the file its real size', async () => {
    const media = box('mdat', new Uint8Array(32).fill(7));
    const moov = openBox(
      'moov',
      box(
        'trak',
        box(
          'mdia',
          box(
            'minf',
            box(
              'stbl',
              box('stco', new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, FTYP.length + 8])),
            ),
          ),
        ),
      ),
    );
    const file = concat([FTYP, media, moov]);
    const { out } = await rewrite(file);
    expect(topLevel(out)).toEqual(['ftyp', 'moov', 'mdat']);
    expect(new DataView(out.buffer).getUint32(FTYP.length)).toBe(moov.length);
    expect(chunkOffsets(out)).toEqual([FTYP.length + moov.length + 8]);
  });

  it('leaves alone what it cannot rewrite safely', async () => {
    const notMp4 = new TextEncoder().encode('this is not a video at all, honestly');
    expect((await planFastStart(notMp4.length, readerOf(notMp4))).kind).toBe('unsupported');

    const noMovie = concat([FTYP, box('mdat', new Uint8Array(16))]);
    expect(await planFastStart(noMovie.length, readerOf(noMovie))).toMatchObject({
      kind: 'unsupported',
      reason: 'missing-boxes',
    });

    // A box claiming to be longer than the file.
    const { file } = phoneRecording();
    const truncated = file.subarray(0, file.length - 10);
    expect((await planFastStart(truncated.length, readerOf(truncated))).kind).toBe('unsupported');

    // A chunk table that claims more entries than it holds.
    const broken = concat([
      FTYP,
      box('mdat', new Uint8Array(8)),
      movie([{ table: 'stco', offsets: [FTYP.length + 8] }]),
    ]);
    const view = new DataView(broken.buffer);
    const stco = broken.findIndex((_, at) => bytesAt(broken, at, 4) === 'stco' && at > FTYP.length);
    view.setUint32(stco + 8, 1000);
    expect(await planFastStart(broken.length, readerOf(broken))).toMatchObject({
      kind: 'unsupported',
      reason: 'broken-movie',
    });

    expect((await planFastStart(4, readerOf(new Uint8Array(4)))).kind).toBe('unsupported');
  });
});
