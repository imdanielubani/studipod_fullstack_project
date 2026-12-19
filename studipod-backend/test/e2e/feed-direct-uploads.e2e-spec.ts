import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import type { ObjectStorage } from '../../src/integrations/cloudflare-r2/object-storage';
import type { RemoveReplacedJob } from '../../src/queues/jobs/feed-media-jobs';
import { FeedMediaProcessor } from '../../src/queues/processors/feed-media.processor';
import { FeedMediaProducer } from '../../src/queues/producers/feed-media.producer';
import { FEED_CANDIDATE_RULES as RULES } from '../../src/modules/feed/feed.constants';
import {
  createTestApp,
  resetState,
  TEST_UPLOAD_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const HOUR = 3_600_000;

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;

interface Person {
  id: string;
  token: string;
}

interface Direct {
  id: string;
  uploadUrl: string;
  contentType: string;
  expiresAt: string;
}

interface Upload {
  id: string;
  kind: 'photo' | 'video';
  url: string | null;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  sizeBytes: number;
}

const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;

function headers(person?: Person): Record<string, string> {
  return {
    origin: WEBAPP_ORIGIN,
    'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
    ...(person ? { authorization: `Bearer ${person.token}` } : {}),
  };
}

async function candidate(firstName: string, lastName: string, verified = true): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: verified ? new Date() : null,
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

function box(type: string, body: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8, 0);
  header.write(type, 4, 'ascii');
  return Buffer.concat([header, body]);
}

/** An MP4 of `seconds` with `dataBytes` of video data before the movie box, as phones write. */
function clip(seconds: number, dataBytes = 1024, brand = 'isom'): Buffer {
  const mvhd = Buffer.alloc(20);
  mvhd.writeUInt32BE(600, 12);
  mvhd.writeUInt32BE(seconds * 600, 16);
  return Buffer.concat([
    box('ftyp', Buffer.from(`${brand}\0\0\0\0`, 'latin1')),
    box('mdat', Buffer.alloc(dataBytes, 1)),
    box('moov', box('mvhd', mvhd)),
  ]);
}

const png = (width = 36, height = 64) =>
  sharp({ create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } } })
    .png()
    .toBuffer();

function start(person: Person | undefined, body: object): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method: 'POST',
    url: `${API}/feed/uploads/direct`,
    headers: headers(person),
    payload: body as Record<string, unknown>,
  });
}

function complete(
  person: Person,
  id: string,
  poster?: { data: Buffer; field?: string },
): Promise<LightMyRequestResponse> {
  if (!poster) {
    return t.app.inject({
      method: 'POST',
      url: `${API}/feed/uploads/direct/${id}/complete`,
      headers: headers(person),
    });
  }
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${poster.field ?? 'poster'}"; filename="cover.png"\r\nContent-Type: image/png\r\n\r\n`,
    ),
    poster.data,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return t.app.inject({
    method: 'POST',
    url: `${API}/feed/uploads/direct/${id}/complete`,
    headers: { ...headers(person), 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload,
  });
}

/** Starts a direct upload of `file` and sends it, like the browser. */
async function send(person: Person, file: Buffer, contentType = 'video/mp4'): Promise<Direct> {
  const started = await start(person, {
    contentType,
    sizeBytes: file.length,
    fileName: 'bohr effect.mp4',
  });
  expect(started.statusCode).toBe(201);
  const direct = data<Direct>(started);
  expect(t.storage.browserPut(direct.uploadUrl, file, contentType)).toBe(200);
  return direct;
}

const keyOf = (direct: Direct) => new URL(direct.uploadUrl).pathname.slice(1);

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Feed video uploads straight to storage', () => {
  it('hands out a PUT link bound to the type and size, then finishes into an upload', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const file = clip(120, 2 * 1024 * 1024);
    const started = await start(amara, {
      contentType: 'video/mp4',
      sizeBytes: file.length,
      fileName: 'bohr effect.mp4',
    });
    expect(started.statusCode).toBe(201);
    const direct = data<Direct>(started);
    expect(direct.contentType).toBe('video/mp4');
    expect(direct.uploadUrl).toMatch(new RegExp(`^${TEST_UPLOAD_URL}/feed/${amara.id}/.+\\.mp4`));
    const expiresIn = new Date(direct.expiresAt).getTime() - Date.now();
    expect(expiresIn).toBeGreaterThan(0);
    expect(expiresIn).toBeLessThanOrEqual(RULES.directUploadLinkSeconds * 1000);

    // Storage refuses another size or type, and nothing is finished before the file is there.
    expect(t.storage.browserPut(direct.uploadUrl, file.subarray(1), 'video/mp4')).toBe(403);
    expect(t.storage.browserPut(direct.uploadUrl, file, 'video/quicktime')).toBe(403);
    const early = await complete(amara, direct.id);
    expect(early.statusCode).toBe(400);
    expect(errorOf(early).code).toBe('feed.upload_not_found');

    expect(t.storage.browserPut(direct.uploadUrl, file, 'video/mp4')).toBe(200);
    const done = await complete(amara, direct.id, { data: await png() });
    expect(done.statusCode).toBe(201);
    const upload = data<Upload>(done);
    expect(upload).toMatchObject({
      kind: 'video',
      durationSeconds: 120,
      sizeBytes: file.length,
      width: 36,
      height: 64,
    });
    expect(upload.posterUrl).toMatch(/-cover\.png\?/);
    // Only the head and the movie box were read, not the 2 MB of video data.
    expect(t.storage.rangeBytesRead).toBeLessThan(200 * 1024);
    expect(await t.prisma.feedDirectUpload.count()).toBe(0);
    expect(await t.prisma.feedUpload.findUnique({ where: { id: upload.id } })).toMatchObject({
      fileKey: keyOf(direct),
      fileName: 'bohr effect.mp4',
    });

    // It shares like any other upload.
    const reel = await t.app.inject({
      method: 'POST',
      url: `${API}/feed/reels`,
      headers: headers(amara),
      payload: {
        audience: 'everyone',
        examIds: [],
        commentsOff: false,
        uploadId: upload.id,
        caption: 'Bohr effect',
        startMs: 0,
        endMs: 42_000,
      },
    });
    expect(reel.statusCode).toBe(201);

    // Finishing twice doesn't make a second upload.
    const again = await complete(amara, direct.id);
    expect(again.statusCode).toBe(400);
    expect(errorOf(again).code).toBe('feed.upload_not_found');
  });

  it('finishes without a cover still, and reads QuickTime from the contents', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const direct = await send(amara, clip(30, 1024, 'qt  '), 'video/quicktime');
    const done = await complete(amara, direct.id);
    expect(done.statusCode).toBe(201);
    expect(data<Upload>(done)).toMatchObject({
      kind: 'video',
      posterUrl: null,
      durationSeconds: 30,
    });
    expect(await t.prisma.feedUpload.findFirst()).toMatchObject({
      contentType: 'video/quicktime',
    });
  });

  it('checks the declared type and size and who may post before giving a link', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    expect((await start(undefined, { contentType: 'video/mp4', sizeBytes: 10 })).statusCode).toBe(
      401,
    );
    const photo = await start(amara, { contentType: 'image/jpeg', sizeBytes: 10 });
    expect(photo.statusCode).toBe(415);
    expect(errorOf(photo).code).toBe('feed.file_unsupported');
    const huge = await start(amara, {
      contentType: 'video/mp4',
      sizeBytes: RULES.videoMaxBytes + 1,
    });
    expect(huge.statusCode).toBe(413);
    expect(errorOf(huge).code).toBe('feed.file_too_large');
    expect((await start(amara, { contentType: 'video/mp4' })).statusCode).toBe(400);
    expect((await start(amara, { contentType: 'video/mp4', sizeBytes: 0 })).statusCode).toBe(400);
    expect((await start(amara, { contentType: 'video/mp4', sizeBytes: 1.5 })).statusCode).toBe(400);

    const unverified = await candidate('Chidi', 'Okafor', false);
    const refused = await start(unverified, { contentType: 'video/mp4', sizeBytes: 10 });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('feed.email_not_verified');

    t.storage.privateConfigured = false;
    const off = await start(amara, { contentType: 'video/mp4', sizeBytes: 10 });
    expect(off.statusCode).toBe(503);
    expect(errorOf(off).code).toBe('feed.files_unavailable');
    expect(await t.prisma.feedDirectUpload.count()).toBe(0);
  });

  it('deletes a stored file that is not a video or is too long', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const text = await send(amara, Buffer.from('definitely not a movie file'));
    const refused = await complete(amara, text.id);
    expect(refused.statusCode).toBe(415);
    expect(t.storage.privateObjects.has(keyOf(text))).toBe(false);

    const long = await send(amara, clip(11 * 60));
    const tooLong = await complete(amara, long.id);
    expect(tooLong.statusCode).toBe(400);
    expect(errorOf(tooLong).code).toBe('feed.video_too_long');
    expect(t.storage.privateObjects.has(keyOf(long))).toBe(false);
    expect(await t.prisma.feedDirectUpload.count()).toBe(0);
    expect(await t.prisma.feedUpload.count()).toBe(0);
  });

  it('refuses a cover still that is not a photo, another part, or someone else’s upload', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const direct = await send(amara, clip(10));

    const notPhoto = await complete(amara, direct.id, { data: Buffer.from('nope') });
    expect(notPhoto.statusCode).toBe(415);
    const tooBig = await complete(amara, direct.id, {
      data: Buffer.alloc(RULES.posterMaxBytes + 1),
    });
    expect(tooBig.statusCode).toBe(415);
    const wrongPart = await complete(amara, direct.id, { data: await png(), field: 'file' });
    expect(wrongPart.statusCode).toBe(400);
    expect(errorOf(wrongPart).code).toBe('feed.file_missing');

    const theirs = await complete(chidi, direct.id);
    expect(theirs.statusCode).toBe(400);
    expect(errorOf(theirs).code).toBe('feed.upload_not_found');
    // The video stays, so Amara can still finish it.
    expect((await complete(amara, direct.id)).statusCode).toBe(201);
  });

  it('cleans up unfinished uploads and caps how many can be open', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const stale = await send(amara, clip(10));
    await t.prisma.feedDirectUpload.updateMany({
      data: { createdAt: new Date(Date.now() - RULES.directUploadLifetimeMs - HOUR) },
    });
    // Too old to finish, and removed with its file the next time Amara uploads.
    expect((await complete(amara, stale.id)).statusCode).toBe(400);
    expect(t.storage.privateObjects.has(keyOf(stale))).toBe(true);

    for (let index = 0; index < RULES.directUploadMaxOpen; index += 1) {
      expect((await start(amara, { contentType: 'video/mp4', sizeBytes: 100 })).statusCode).toBe(
        201,
      );
    }
    expect(t.storage.privateObjects.has(keyOf(stale))).toBe(false);
    const capped = await start(amara, { contentType: 'video/mp4', sizeBytes: 100 });
    expect(capped.statusCode).toBe(429);
    expect(errorOf(capped).code).toBe('feed.too_many_uploads');
  });
});

/** The order of a file's top-level boxes. */
function boxesOf(file: Buffer): string[] {
  const types: string[] = [];
  for (let at = 0; at + 8 <= file.length; at += file.readUInt32BE(at) || file.length - at) {
    types.push(file.toString('ascii', at + 4, at + 8));
  }
  return types;
}

/** POST /feed/uploads with one file, as the composer does when storage can't take it directly. */
function uploadThroughApi(person: Person, file: Buffer): Promise<LightMyRequestResponse> {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  const payload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="clip.mp4"\r\nContent-Type: video/mp4\r\n\r\n`,
    ),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return t.app.inject({
    method: 'POST',
    url: `${API}/feed/uploads`,
    headers: { ...headers(person), 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload,
  });
}

describe('Feed videos start playing at once (fast start)', () => {
  it('saves a phone video sent through the API with its movie box first', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const file = clip(20, 4096);
    expect(boxesOf(file)).toEqual(['ftyp', 'mdat', 'moov']);
    const response = await uploadThroughApi(amara, file);
    expect(response.statusCode).toBe(201);
    const upload = await t.prisma.feedUpload.findFirstOrThrow();
    const stored = t.storage.privateObjects.get(upload.fileKey)!.body;
    expect(boxesOf(stored)).toEqual(['ftyp', 'moov', 'mdat']);
    expect(stored.length).toBe(file.length);
    expect(upload.sizeBytes).toBe(file.length);
  });

  it('has the worker fast start a direct upload and swap it in without breaking links', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const producer = t.app.get(FeedMediaProducer);
    const queued = jest.spyOn(producer, 'fastStart');
    const direct = await send(amara, clip(20, 4096));
    const done = await complete(amara, direct.id);
    expect(done.statusCode).toBe(201);
    const oldKey = keyOf(direct);
    expect(queued).toHaveBeenCalledWith({ ownerId: amara.id, fileKey: oldKey });
    queued.mockRestore();

    // The worker's job, with its follow-up captured instead of queued.
    const later: RemoveReplacedJob[] = [];
    const worker = new FeedMediaProcessor(
      t.prisma,
      t.storage as unknown as ObjectStorage,
      {
        removeReplaced: (job: RemoveReplacedJob) => {
          later.push(job);
          return Promise.resolve(true);
        },
      } as unknown as FeedMediaProducer,
      { signedUrlTtlSeconds: 300 } as never,
    );
    expect(await worker.fastStart({ ownerId: amara.id, fileKey: oldKey })).toBe('rewritten');
    const upload = await t.prisma.feedUpload.findFirstOrThrow();
    expect(upload.fileKey).toBe(oldKey.replace(/\.mp4$/, '-faststart.mp4'));
    expect(boxesOf(t.storage.privateObjects.get(upload.fileKey)!.body)).toEqual([
      'ftyp',
      'moov',
      'mdat',
    ]);
    // Links already given out still work until they expire.
    expect(t.storage.privateObjects.has(oldKey)).toBe(true);
    expect(await worker.fastStart({ ownerId: amara.id, fileKey: upload.fileKey })).toBe('ready');

    // Shared now, the reel plays the fast-start copy.
    const reel = await t.app.inject({
      method: 'POST',
      url: `${API}/feed/reels`,
      headers: headers(amara),
      payload: {
        audience: 'everyone',
        examIds: [],
        commentsOff: false,
        uploadId: done.json<{ data: Upload }>().data.id,
        caption: 'Bohr effect',
        startMs: 0,
        endMs: 12_000,
      },
    });
    expect(reel.statusCode).toBe(201);
    expect(await t.prisma.feedPost.findFirstOrThrow()).toMatchObject({ videoKey: upload.fileKey });

    expect(later).toEqual([{ ownerId: amara.id, oldKey, newKey: upload.fileKey, round: 1 }]);
    expect(await worker.removeReplaced(later[0]!)).toBe('deleted');
    expect(t.storage.privateObjects.has(oldKey)).toBe(false);
    expect(t.storage.privateObjects.has(upload.fileKey)).toBe(true);
  });
});
