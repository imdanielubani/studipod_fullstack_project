/**
 * Builds tiny MP4 files box by box for the fast start tests: `ftyp`, media data and a `moov`
 * with tracks whose `stco` or `co64` point at each chunk. Not playable, but laid out exactly
 * like a phone recording.
 */

const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

export function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function box(type: string, ...children: Uint8Array[]): Uint8Array {
  const body = concat(children);
  const header = new Uint8Array(8);
  new DataView(header.buffer).setUint32(0, 8 + body.length);
  header.set(ascii(type), 4);
  return concat([header, body]);
}

/** A box whose size field is 0 ("runs to the end of the file"). */
export function openBox(type: string, ...children: Uint8Array[]): Uint8Array {
  const closed = box(type, ...children);
  new DataView(closed.buffer).setUint32(0, 0);
  return closed;
}

function table(type: 'stco' | 'co64', offsets: readonly number[]): Uint8Array {
  const width = type === 'stco' ? 4 : 8;
  const body = new Uint8Array(8 + offsets.length * width);
  const data = new DataView(body.buffer);
  data.setUint32(4, offsets.length);
  offsets.forEach((offset, index) => {
    if (type === 'stco') data.setUint32(8 + index * 4, offset);
    else data.setBigUint64(8 + index * 8, BigInt(offset));
  });
  return box(type, body);
}

export type Track = { readonly table: 'stco' | 'co64'; readonly offsets: readonly number[] };

export function movie(tracks: readonly Track[], extra: readonly Uint8Array[] = []): Uint8Array {
  return box(
    'moov',
    box('mvhd', new Uint8Array(100)),
    ...tracks.map((track) =>
      box(
        'trak',
        box('tkhd', new Uint8Array(84)),
        box(
          'mdia',
          box('mdhd', new Uint8Array(24)),
          box(
            'minf',
            box('stbl', box('stsd', new Uint8Array(8)), table(track.table, track.offsets)),
          ),
        ),
      ),
    ),
    ...extra,
  );
}

/** Reads the chunk offsets of every track, in order, from a file's moov. */
export function chunkOffsets(file: Uint8Array): number[] {
  const data = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const found: number[] = [];
  const walk = (start: number, end: number) => {
    let at = start;
    while (at + 8 <= end) {
      const size = data.getUint32(at) || end - at;
      const type = String.fromCharCode(...file.subarray(at + 4, at + 8));
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) walk(at + 8, at + size);
      if (type === 'stco' || type === 'co64') {
        const count = data.getUint32(at + 12);
        for (let index = 0; index < count; index += 1) {
          found.push(
            type === 'stco'
              ? data.getUint32(at + 16 + index * 4)
              : Number(data.getBigUint64(at + 16 + index * 8)),
          );
        }
      }
      at += size;
    }
  };
  walk(0, file.length);
  return found;
}

export const FTYP = box('ftyp', ascii('isom'), new Uint8Array(4), ascii('isomiso2avc1mp41'));

/**
 * A phone-style recording: ftyp, free, mdat (two tracks' chunks), then moov at the end.
 * Returns the file and the chunk payloads, so a test can check each offset still points at
 * the same bytes.
 */
export function phoneRecording(table: 'stco' | 'co64' = 'stco') {
  const chunks = [ascii('VIDEO-ONE'), ascii('AUDIO-ONE'), ascii('VIDEO-TWO'), ascii('AUDIO-TWO')];
  const free = box('free', new Uint8Array(4));
  const mediaStart = FTYP.length + free.length;
  const offsets: number[] = [];
  let at = mediaStart + 8;
  for (const chunk of chunks) {
    offsets.push(at);
    at += chunk.length;
  }
  const media = box('mdat', ...chunks);
  const moov = movie([
    { table, offsets: [offsets[0]!, offsets[2]!] },
    { table, offsets: [offsets[1]!, offsets[3]!] },
  ]);
  return { file: concat([FTYP, free, media, moov]), chunks, moov };
}

/** Stitches a plan's pieces back into one file. */
export function stitch(
  source: Uint8Array,
  pieces: readonly ({ bytes: Uint8Array } | { start: number; end: number })[],
): Uint8Array {
  return concat(
    pieces.map((piece) =>
      'bytes' in piece ? piece.bytes : source.subarray(piece.start, piece.end),
    ),
  );
}

export const readerOf =
  (file: Uint8Array, calls?: Array<[number, number]>) =>
  (start: number, end: number): Promise<Uint8Array> => {
    calls?.push([start, end]);
    return Promise.resolve(file.subarray(start, Math.min(end, file.length)));
  };
