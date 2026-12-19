import type { Job } from 'bullmq';
import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { FEED_MEDIA_JOBS, type RemoveReplacedJob } from '../jobs/feed-media-jobs';
import type { FeedMediaProducer } from '../producers/feed-media.producer';
import { FeedMediaProcessor } from './feed-media.processor';

function box(type: string, ...children: Buffer[]): Buffer {
  const body = Buffer.concat(children);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8, 0);
  header.write(type, 4, 'ascii');
  return Buffer.concat([header, body]);
}

const FTYP = box('ftyp', Buffer.from('isom\0\0\0\0', 'latin1'));

/** ftyp, mdat, moov with one chunk offset: moov last, as phones write. */
function phoneClip(): Buffer {
  const stco = Buffer.alloc(12);
  stco.writeUInt32BE(1, 4);
  stco.writeUInt32BE(FTYP.length + 8, 8);
  const movie = box('moov', box('trak', box('mdia', box('minf', box('stbl', box('stco', stco))))));
  return Buffer.concat([FTYP, box('mdat', Buffer.from('FRAMES')), movie]);
}

const OWNER = 'owner-1';
const KEY = `feed/${OWNER}/clip.mp4`;
const NEW_KEY = `feed/${OWNER}/clip-faststart.mp4`;

type Row = { table: 'upload' | 'photo' | 'post' | 'story'; key: string };

function setup(rows: Row[] = [{ table: 'upload', key: KEY }]) {
  const objects = new Map<string, Buffer>([[KEY, phoneClip()]]);
  const storage = {
    isPrivateConfigured: () => true,
    headPrivateObject: (key: string) => {
      const body = objects.get(key);
      return Promise.resolve(body ? { sizeBytes: body.length, contentType: 'video/mp4' } : null);
    },
    readPrivateObjectRange: (key: string, start: number, end: number) =>
      Promise.resolve(Buffer.from(objects.get(key)!.subarray(start, end + 1))),
    putPrivateObject: (object: { key: string; body: Buffer }) => {
      objects.set(object.key, object.body);
      return Promise.resolve();
    },
    deletePrivateObjectSafely: (key: string) => {
      objects.delete(key);
      return Promise.resolve();
    },
  };
  const move = (table: Row['table'], keyField: string) => ({
    updateMany: (args: { where: Record<string, unknown>; data: Record<string, string> }) => {
      const from = args.where[keyField];
      const matching = rows.filter((row) => row.table === table && row.key === from);
      matching.forEach((row) => (row.key = args.data[keyField]!));
      return Promise.resolve({ count: matching.length });
    },
    count: (args: { where: Record<string, unknown> }) =>
      Promise.resolve(
        rows.filter((row) => row.table === table && row.key === args.where[keyField]).length,
      ),
  });
  const prisma = {
    feedUpload: move('upload', 'fileKey'),
    feedPhoto: move('photo', 'fileKey'),
    feedPost: move('post', 'videoKey'),
    feedStory: move('story', 'fileKey'),
    $transaction: (work: Promise<unknown>[]) => Promise.all(work),
  };
  const queued: Array<{ job: RemoveReplacedJob; delayMs: number }> = [];
  const producer = {
    removeReplaced: (job: RemoveReplacedJob, delayMs: number) => {
      queued.push({ job, delayMs });
      return Promise.resolve(true);
    },
  };
  const processor = new FeedMediaProcessor(
    prisma as unknown as PrismaService,
    storage as unknown as ObjectStorage,
    producer as unknown as FeedMediaProducer,
    { signedUrlTtlSeconds: 300 } as never,
  );
  return { processor, objects, rows, queued };
}

const topLevel = (file: Buffer) => [file.toString('ascii', 12, 16), file.toString('ascii', 4, 8)];

describe('FeedMediaProcessor', () => {
  it('rewrites a moov-last video to a new key and points every record at it', async () => {
    const rows: Row[] = [
      { table: 'upload', key: KEY },
      { table: 'post', key: KEY },
      { table: 'photo', key: KEY },
      { table: 'story', key: KEY },
      { table: 'photo', key: 'feed/owner-1/other.mp4' },
    ];
    const { processor, objects, queued } = setup(rows);
    const result = await processor.process({
      name: FEED_MEDIA_JOBS.fastStart,
      data: { ownerId: OWNER, fileKey: KEY },
    } as Job);
    expect(result).toBe('rewritten');
    const copy = objects.get(NEW_KEY)!;
    expect(copy.length).toBe(objects.get(KEY)!.length);
    // ftyp first, then moov.
    expect(copy.toString('ascii', FTYP.length + 4, FTYP.length + 8)).toBe('moov');
    expect(topLevel(copy)[1]).toBe('ftyp');
    expect(rows.map((row) => row.key)).toEqual([
      NEW_KEY,
      NEW_KEY,
      NEW_KEY,
      NEW_KEY,
      'feed/owner-1/other.mp4',
    ]);
    // The old copy stays until every link to it has run out (2 windows of 5 minutes + 1).
    expect(objects.has(KEY)).toBe(true);
    expect(queued).toEqual([
      { job: { ownerId: OWNER, oldKey: KEY, newKey: NEW_KEY, round: 1 }, delayMs: 660_000 },
    ]);
  });

  it('does nothing to a video that already starts fast, or is gone', async () => {
    const { processor, objects, queued } = setup();
    await processor.fastStart({ ownerId: OWNER, fileKey: KEY });
    const again = setup();
    again.objects.set(KEY, objects.get(NEW_KEY)!);
    expect(await again.processor.fastStart({ ownerId: OWNER, fileKey: KEY })).toBe('ready');
    expect(again.objects.has(NEW_KEY)).toBe(false);
    expect(await again.processor.fastStart({ ownerId: OWNER, fileKey: 'feed/none.mp4' })).toBe(
      'missing',
    );
    expect(queued).toHaveLength(1);
  });

  it('drops the copy when nothing uses the video any more', async () => {
    const { processor, objects, queued } = setup([]);
    expect(await processor.fastStart({ ownerId: OWNER, fileKey: KEY })).toBe('unused');
    expect(objects.has(NEW_KEY)).toBe(false);
    expect(queued).toHaveLength(0);
  });

  it('deletes the replaced copy later, after moving a record that raced the swap', async () => {
    const rows: Row[] = [{ table: 'upload', key: KEY }];
    const { processor, objects, queued } = setup(rows);
    await processor.fastStart({ ownerId: OWNER, fileKey: KEY });
    // A reel shared from the upload just before the swap still has the old key.
    rows.push({ table: 'post', key: KEY });
    expect(await processor.removeReplaced(queued[0]!.job)).toBe('waiting');
    expect(rows.map((row) => row.key)).toEqual([NEW_KEY, NEW_KEY]);
    expect(objects.has(KEY)).toBe(true);
    expect(queued[1]?.job.round).toBe(2);
    expect(await processor.removeReplaced(queued[1]!.job)).toBe('deleted');
    expect(objects.has(KEY)).toBe(false);
    expect(objects.has(NEW_KEY)).toBe(true);
  });

  it('removes both copies when everything using them was deleted', async () => {
    const rows: Row[] = [{ table: 'upload', key: KEY }];
    const { processor, objects, queued } = setup(rows);
    await processor.fastStart({ ownerId: OWNER, fileKey: KEY });
    rows.splice(0);
    expect(await processor.removeReplaced(queued[0]!.job)).toBe('deleted');
    expect(objects.size).toBe(0);
  });
});
