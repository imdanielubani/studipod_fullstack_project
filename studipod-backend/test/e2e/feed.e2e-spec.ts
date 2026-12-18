import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import {
  createTestApp,
  resetState,
  TEST_PRIVATE_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';
const PRIMARY = 'gb-primary-frca';
const HOUR = 3_600_000;

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: WEBAPP_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

interface Person {
  id: string;
  token: string;
}

interface PersonView {
  id: string;
  fullName: string;
  relationship: string;
}

interface Comment {
  id: string;
  text: string;
  likeCount: number;
  isLiked: boolean;
  canDelete: boolean;
  replies: Comment[];
}

interface Post {
  id: string;
  kind: 'post' | 'reel';
  author: PersonView;
  caption: string;
  media: { id: string; kind: string; url: string | null; posterUrl: string | null; alt: string }[];
  video: { url: string | null; posterUrl: string | null; startMs: number; endMs: number } | null;
  audience: string;
  exams: { id: string; name: string }[];
  likeCount: number;
  isLiked: boolean;
  likedBy: PersonView | null;
  commentCount: number;
  shareCount: number;
  isSaved: boolean;
  isEdited: boolean;
  commentsOff: boolean;
  isSeen: boolean;
  status: string;
  previewComments: Comment[];
}

interface Page {
  items: Post[];
  nextCursor: string | null;
}

interface Upload {
  id: string;
  kind: 'photo' | 'video';
  url: string | null;
  posterUrl: string | null;
  durationSeconds: number | null;
}

/** A verified candidate preparing for `exams`. */
async function candidate(
  firstName: string,
  lastName: string,
  exams: string[] = [FRCA],
  verified = true,
): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: verified ? new Date() : null,
      onboarding: {
        create: {
          answers: { exam: { exams: exams.map((examId) => ({ examId, month: null })) } },
          completedSteps: ['exam'],
          answeredSteps: ['exam'],
          finishedAt: new Date(),
        },
      },
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

/** Lets a candidate's next posts go live straight away (as after a first post is approved). */
async function trusted(person: Person): Promise<void> {
  await t.prisma.feedPost.create({
    data: {
      kind: 'POST',
      authorId: person.id,
      text: 'An older post',
      audience: 'EVERYONE',
      status: 'LIVE',
      createdAt: new Date(Date.now() - 72 * HOUR),
      publishedAt: new Date(Date.now() - 72 * HOUR),
    },
  });
}

function multipart(files: { field: string; data: Buffer; name: string; type: string }[]) {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  const parts: Buffer[] = [];
  for (const file of files) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`,
      ),
      file.data,
      Buffer.from('\r\n'),
    );
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function upload(
  person: Person,
  files: { field: string; data: Buffer; name: string; type: string }[],
): Promise<LightMyRequestResponse> {
  const { payload, contentType } = multipart(files);
  return t.app.inject({
    method: 'POST',
    url: `${API}/feed/uploads`,
    headers: {
      origin: WEBAPP_ORIGIN,
      authorization: `Bearer ${person.token}`,
      'content-type': contentType,
    },
    payload,
  });
}

const png = (width = 64, height = 48) =>
  sharp({ create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } } })
    .png()
    .toBuffer();

/** The smallest MP4 with a movie header of `seconds`. */
function clip(seconds: number): Buffer {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write('ftyp', 4, 'ascii');
  ftyp.write('isom', 8, 'ascii');
  const mvhd = Buffer.alloc(28);
  mvhd.writeUInt32BE(28, 0);
  mvhd.write('mvhd', 4, 'ascii');
  mvhd.writeUInt32BE(600, 20);
  mvhd.writeUInt32BE(seconds * 600, 24);
  const moov = Buffer.concat([Buffer.alloc(8), mvhd]);
  moov.writeUInt32BE(moov.length, 0);
  moov.write('moov', 4, 'ascii');
  return Buffer.concat([ftyp, moov]);
}

async function photoUpload(person: Person): Promise<Upload> {
  const response = await upload(person, [
    { field: 'file', data: await png(), name: 'notes.png', type: 'image/png' },
  ]);
  expect(response.statusCode).toBe(201);
  return data<Upload>(response);
}

async function videoUpload(person: Person, seconds = 30): Promise<Upload> {
  const response = await upload(person, [
    { field: 'file', data: clip(seconds), name: 'clip.mp4', type: 'video/mp4' },
    { field: 'poster', data: await png(36, 64), name: 'cover.png', type: 'image/png' },
  ]);
  expect(response.statusCode).toBe(201);
  return data<Upload>(response);
}

const NEW_POST = { audience: 'everyone', examIds: [], commentsOff: false, aspect: 'original' };
const NEW_REEL = { audience: 'everyone', examIds: [], commentsOff: false };

async function share(person: Person, body: object = {}): Promise<Post> {
  const response = await call('POST', '/feed/posts', person.token, {
    ...NEW_POST,
    caption: 'My one-page summary of ultrasound physics.',
    media: [],
    ...body,
  });
  expect(response.statusCode).toBe(201);
  return data<Post>(response);
}

const home = async (person: Person) => data<Page>(await call('GET', '/feed', person.token));
const homeIds = async (person: Person) => (await home(person)).items.map((item) => item.id);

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

describe('Feed', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/feed')).statusCode).toBe(401);
    expect((await call('POST', '/feed/posts', undefined, {})).statusCode).toBe(401);
  });

  it('holds a first post for review, shown only to its author, then posts go live', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    expect(
      data<{ needsReview: boolean; canPost: boolean }>(
        await call('GET', '/feed/status', amara.token),
      ),
    ).toMatchObject({ canPost: true, needsReview: true });

    const photo = await photoUpload(amara);
    expect(photo.url).toMatch(new RegExp(`^${TEST_PRIVATE_URL}/feed/${amara.id}/`));
    const first = await share(amara, { media: [{ uploadId: photo.id, alt: 'Notes' }] });
    expect(first).toMatchObject({ status: 'inReview', kind: 'post' });
    expect(first.media).toHaveLength(1);
    expect(first.media[0]).toMatchObject({ kind: 'photo', alt: 'Notes' });
    expect(first.media[0]!.url).toContain(`${TEST_PRIVATE_URL}/feed/${amara.id}/`);
    // The upload is used up.
    expect(await t.prisma.feedUpload.count()).toBe(0);

    expect(await homeIds(amara)).toEqual([first.id]);
    expect(await homeIds(chidi)).toEqual([]);
    expect((await call('GET', `/feed/posts/${first.id}`, chidi.token)).statusCode).toBe(404);

    await t.prisma.feedPost.update({
      where: { id: first.id },
      data: { status: 'LIVE', publishedAt: new Date() },
    });
    expect(await homeIds(chidi)).toEqual([first.id]);
    const second = await share(amara, { caption: 'Second' });
    expect(second.status).toBe('live');
    expect(await homeIds(chidi)).toEqual([second.id, first.id]);
  });

  it('shares with an exam or with study partners only', async () => {
    const amara = await candidate('Amara', 'Nwosu', [FRCA, PRIMARY]);
    const sameExam = await candidate('Chidi', 'Okafor', [FRCA]);
    const otherExam = await candidate('Tunde', 'Bello', ['gb-mrcp-part-1']);
    const partner = await candidate('Ngozi', 'Eze', ['gb-mrcp-part-1']);
    await partners(amara, partner);
    await trusted(amara);

    const exam = await share(amara, { audience: 'exam', examIds: [FRCA, PRIMARY] });
    expect(exam.exams.map((item) => item.id)).toEqual([FRCA, PRIMARY]);
    const forPartners = await share(amara, { audience: 'partners' });

    expect(await homeIds(sameExam)).toEqual([exam.id]);
    expect(await homeIds(otherExam)).toEqual([]);
    expect(await homeIds(partner)).toEqual([forPartners.id]);
    expect((await home(partner)).items[0]!.author.relationship).toBe('partner');

    const notMine = await call('POST', '/feed/posts', amara.token, {
      ...NEW_POST,
      caption: 'x',
      media: [],
      audience: 'exam',
      examIds: ['gb-mrcp-part-1'],
    });
    expect(notMine.statusCode).toBe(400);
    expect(errorOf(notMine).details?.[0]?.field).toBe('examIds');
    const none = await call('POST', '/feed/posts', amara.token, {
      ...NEW_POST,
      caption: 'x',
      media: [],
      audience: 'exam',
    });
    expect(none.statusCode).toBe(400);
  });

  it('needs a confirmed email and no pause to post', async () => {
    const unverified = await candidate('Amara', 'Nwosu', [FRCA], false);
    const blocked = await call('POST', '/feed/posts', unverified.token, {
      ...NEW_POST,
      caption: 'Hello',
      media: [],
    });
    expect(blocked.statusCode).toBe(403);
    expect(errorOf(blocked).code).toBe('feed.email_not_verified');

    const paused = await candidate('Chidi', 'Okafor');
    const until = new Date(Date.now() + 48 * HOUR);
    await t.prisma.feedPostingPause.create({
      data: { userId: paused.id, reason: 'Spam', until },
    });
    const response = await upload(paused, [
      { field: 'file', data: await png(), name: 'a.png', type: 'image/png' },
    ]);
    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toMatchObject({
      code: 'feed.posting_paused',
      meta: { until: until.toISOString() },
    });
    expect(
      data<{ canPost: boolean; reason: string }>(await call('GET', '/feed/status', paused.token)),
    ).toMatchObject({ canPost: false, reason: 'paused' });
  });

  it('checks uploads from their contents', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const text = await upload(amara, [
      { field: 'file', data: Buffer.from('not a photo'), name: 'a.jpg', type: 'image/jpeg' },
    ]);
    expect(text.statusCode).toBe(415);
    expect((await upload(amara, [])).statusCode).toBe(400);
    const long = await upload(amara, [
      { field: 'file', data: clip(11 * 60), name: 'long.mp4', type: 'video/mp4' },
    ]);
    expect(long.statusCode).toBe(400);
    expect(errorOf(long).code).toBe('feed.video_too_long');

    const someoneElse = await candidate('Chidi', 'Okafor');
    const theirs = await photoUpload(someoneElse);
    const stolen = await call('POST', '/feed/posts', amara.token, {
      ...NEW_POST,
      caption: '',
      media: [{ uploadId: theirs.id, alt: '' }],
    });
    expect(stolen.statusCode).toBe(400);
    expect(errorOf(stolen).code).toBe('feed.upload_not_found');
  });

  it('shares reels that play the trimmed part of a real video', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    await partners(amara, chidi);
    await trusted(amara);

    const video = await videoUpload(amara, 120);
    expect(video).toMatchObject({ kind: 'video', durationSeconds: 120 });
    expect(video.posterUrl).toMatch(/-cover\.png\?/);
    const tooLong = await call('POST', '/feed/reels', amara.token, {
      ...NEW_REEL,
      uploadId: video.id,
      caption: 'Bohr effect',
      startMs: 0,
      endMs: 95_000,
    });
    expect(tooLong.statusCode).toBe(400);
    expect(errorOf(tooLong).code).toBe('feed.video_too_long');

    const created = await call('POST', '/feed/reels', amara.token, {
      ...NEW_REEL,
      uploadId: video.id,
      caption: 'Bohr effect',
      startMs: 10_000,
      endMs: 52_000,
    });
    expect(created.statusCode).toBe(201);
    const reel = data<Post>(created);
    expect(reel).toMatchObject({ kind: 'reel', status: 'live' });
    expect(reel.video).toMatchObject({ startMs: 10_000, endMs: 52_000 });
    expect(reel.video?.url).toMatch(new RegExp(`^${TEST_PRIVATE_URL}/feed/${amara.id}/.+\\.mp4`));

    const row = data<{
      mine: Post[];
      groups: { person: PersonView; reels: Post[]; hasUnseen: boolean }[];
    }>(await call('GET', '/feed/reels/partners', chidi.token));
    expect(row.mine).toEqual([]);
    expect(row.groups).toHaveLength(1);
    expect(row.groups[0]).toMatchObject({ person: { id: amara.id }, hasUnseen: true });
    expect(
      data<{ mine: Post[] }>(await call('GET', '/feed/reels/partners', amara.token)).mine,
    ).toHaveLength(1);

    expect((await call('PUT', `/feed/reels/${reel.id}/seen`, chidi.token)).statusCode).toBe(204);
    const after = data<{ groups: { hasUnseen: boolean }[] }>(
      await call('GET', '/feed/reels/partners', chidi.token),
    );
    expect(after.groups[0]!.hasUnseen).toBe(false);
    const tab = data<Page>(await call('GET', '/feed/reels?tab=partners', chidi.token));
    expect(tab.items.map((item) => item.id)).toEqual([reel.id]);
    expect(data<Page>(await call('GET', '/feed/reels?tab=forYou', chidi.token)).items).toEqual([]);
  });

  it('keeps posts in the feed for 24 hours and on profiles after', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    await trusted(amara);
    const post = await share(amara);
    await t.prisma.feedPost.update({
      where: { id: post.id },
      data: {
        publishedAt: new Date(Date.now() - 25 * HOUR),
        createdAt: new Date(Date.now() - 25 * HOUR),
      },
    });
    expect(await homeIds(chidi)).toEqual([]);
    const profile = data<Page>(await call('GET', `/feed/people/${amara.id}/posts`, chidi.token));
    expect(profile.items.map((item) => item.id)).toContain(post.id);
    expect((await call('GET', `/feed/posts/${post.id}`, chidi.token)).statusCode).toBe(200);
  });

  it('likes, saves, hides and counts shares', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    await partners(amara, chidi);
    await trusted(amara);
    const post = await share(amara);

    expect(data(await call('PUT', `/feed/posts/${post.id}/like`, chidi.token))).toEqual({
      isLiked: true,
      likeCount: 1,
    });
    expect(data(await call('PUT', `/feed/posts/${post.id}/like`, chidi.token))).toEqual({
      isLiked: true,
      likeCount: 1,
    });
    const seenByAmara = data<Post>(await call('GET', `/feed/posts/${post.id}`, amara.token));
    expect(seenByAmara).toMatchObject({ likeCount: 1, isLiked: false, likedBy: { id: chidi.id } });
    const likers = data<{ items: PersonView[]; total: number }>(
      await call('GET', `/feed/posts/${post.id}/likes`, amara.token),
    );
    expect(likers).toMatchObject({ total: 1, items: [{ id: chidi.id }] });

    expect(data(await call('PUT', `/feed/posts/${post.id}/save`, chidi.token))).toEqual({
      isSaved: true,
    });
    const saved = data<Page>(await call('GET', '/feed/saved', chidi.token));
    expect(saved.items.map((item) => item.id)).toEqual([post.id]);
    expect(saved.items[0]!.isSaved).toBe(true);
    await call('DELETE', `/feed/posts/${post.id}/save`, chidi.token);
    expect(data<Page>(await call('GET', '/feed/saved', chidi.token)).items).toEqual([]);

    expect(data(await call('POST', `/feed/posts/${post.id}/shares`, chidi.token))).toEqual({
      shareCount: 1,
    });

    const hide = await call('PUT', `/feed/posts/${post.id}/dismissal`, chidi.token, {
      kind: 'hide',
    });
    expect(hide.statusCode).toBe(204);
    expect(await homeIds(chidi)).not.toContain(post.id);
    await call('DELETE', `/feed/posts/${post.id}/dismissal`, chidi.token);
    expect(await homeIds(chidi)).toContain(post.id);
    const own = await call('PUT', `/feed/posts/${post.id}/dismissal`, amara.token, {
      kind: 'hide',
    });
    expect(own.statusCode).toBe(403);
  });

  it('comments with one level of replies and respects comments off', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    await trusted(amara);
    const post = await share(amara);

    const top = data<Comment>(
      await call('POST', `/feed/posts/${post.id}/comments`, chidi.token, { text: 'Brilliant' }),
    );
    const reply = data<Comment>(
      await call('POST', `/feed/posts/${post.id}/comments`, tunde.token, {
        text: 'Agreed',
        parentId: top.id,
      }),
    );
    const replyToReply = await call('POST', `/feed/posts/${post.id}/comments`, amara.token, {
      text: 'Thanks both',
      parentId: reply.id,
    });
    expect(replyToReply.statusCode).toBe(201);

    expect(data(await call('PUT', `/feed/comments/${top.id}/like`, amara.token))).toEqual({
      isLiked: true,
      likeCount: 1,
    });
    const page = data<{ items: Comment[]; total: number }>(
      await call('GET', `/feed/posts/${post.id}/comments`, amara.token),
    );
    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      text: 'Brilliant',
      likeCount: 1,
      isLiked: true,
      canDelete: true,
    });
    expect(page.items[0]!.replies.map((item) => item.text)).toEqual(['Agreed', 'Thanks both']);
    expect(data<Post>(await call('GET', `/feed/posts/${post.id}`, tunde.token)).commentCount).toBe(
      3,
    );

    // Someone else's comment on someone else's post: not theirs to delete.
    expect((await call('DELETE', `/feed/comments/${top.id}`, tunde.token)).statusCode).toBe(404);
    // The post's author can delete any comment on it, with its replies.
    expect((await call('DELETE', `/feed/comments/${top.id}`, amara.token)).statusCode).toBe(204);
    expect(
      data<{ total: number }>(await call('GET', `/feed/posts/${post.id}/comments`, amara.token))
        .total,
    ).toBe(0);

    const off = await call('PATCH', `/feed/posts/${post.id}`, amara.token, { commentsOff: true });
    expect(data<Post>(off).commentsOff).toBe(true);
    const refused = await call('POST', `/feed/posts/${post.id}/comments`, chidi.token, {
      text: 'Hi',
    });
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused).code).toBe('feed.comments_off');
  });

  it('edits and deletes the candidate’s own posts with their files', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    await trusted(amara);
    const photo = await photoUpload(amara);
    const post = await share(amara, { media: [{ uploadId: photo.id, alt: '' }] });

    const edited = data<Post>(
      await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
        caption: 'Updated summary',
        alts: [{ mediaId: post.media[0]!.id, alt: 'A table of probe frequencies' }],
      }),
    );
    expect(edited).toMatchObject({ caption: 'Updated summary', isEdited: true });
    expect(edited.media[0]!.alt).toBe('A table of probe frequencies');
    expect(
      (await call('PATCH', `/feed/posts/${post.id}`, chidi.token, { caption: 'x' })).statusCode,
    ).toBe(404);

    const keys = [...t.storage.privateObjects.keys()].filter((key) =>
      key.startsWith(`feed/${amara.id}/`),
    );
    expect(keys).toHaveLength(1);
    expect((await call('DELETE', `/feed/posts/${post.id}`, chidi.token)).statusCode).toBe(404);
    expect((await call('DELETE', `/feed/posts/${post.id}`, amara.token)).statusCode).toBe(204);
    expect(t.storage.privateObjects.has(keys[0]!)).toBe(false);
    expect((await call('GET', `/feed/posts/${post.id}`, amara.token)).statusCode).toBe(404);
  });

  it('adds, removes and reorders the photos and videos of a post', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    await trusted(amara);
    const [first, second, third] = [
      await photoUpload(amara),
      await photoUpload(amara),
      await photoUpload(amara),
    ];
    const post = await share(amara, {
      media: [
        { uploadId: first.id, alt: 'One' },
        { uploadId: second.id, alt: 'Two' },
        { uploadId: third.id, alt: 'Three' },
      ],
    });
    expect(post.isEdited).toBe(false);
    const [one, two, three] = post.media;
    const rows = await t.prisma.feedPhoto.findMany({
      where: { postId: post.id },
      select: { id: true, fileKey: true },
    });
    const removedKey = rows.find((row) => row.id === two!.id)!.fileKey;
    expect(t.storage.privateObjects.has(removedKey)).toBe(true);

    const video = await videoUpload(amara, 20);
    const response = await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
      media: [
        { mediaId: three!.id, alt: 'Three, now first' },
        { uploadId: video.id, alt: 'A short clip' },
        { mediaId: one!.id, alt: 'One' },
      ],
      alts: [{ mediaId: one!.id, alt: 'Ignored when media is given' }],
    });
    expect(response.statusCode).toBe(200);
    const edited = data<Post>(response);
    expect(edited.isEdited).toBe(true);
    expect(edited.media[0]!.id).toBe(three!.id);
    expect(edited.media[2]!.id).toBe(one!.id);
    expect(edited.media.map((item) => item.kind)).toEqual(['photo', 'video', 'photo']);
    expect(edited.media.map((item) => item.alt)).toEqual([
      'Three, now first',
      'A short clip',
      'One',
    ]);
    expect(edited.media[1]!.posterUrl).toBeTruthy();

    // The left-out photo is gone with its file; the upload is used up.
    expect(await t.prisma.feedPhoto.count({ where: { id: two!.id } })).toBe(0);
    expect(t.storage.privateObjects.has(removedKey)).toBe(false);
    expect(await t.prisma.feedUpload.count()).toBe(0);
    const fetched = data<Post>(await call('GET', `/feed/posts/${post.id}`, amara.token));
    expect(fetched.media.map((item) => item.id)).toEqual(edited.media.map((item) => item.id));

    // An upload can't be added twice.
    const again = await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
      media: [{ uploadId: video.id, alt: '' }],
    });
    expect(again.statusCode).toBe(400);
    expect(errorOf(again).code).toBe('feed.upload_not_found');
  });

  it('refuses media changes that don’t fit the post', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    await trusted(amara);
    const photo = await photoUpload(amara);
    const post = await share(amara, { caption: '', media: [{ uploadId: photo.id, alt: '' }] });

    const unknown = await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
      media: [{ mediaId: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', alt: '' }],
    });
    expect(unknown.statusCode).toBe(400);
    expect(errorOf(unknown).details?.[0]?.field).toBe('media');

    const twice = await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
      media: [
        { mediaId: post.media[0]!.id, alt: '' },
        { mediaId: post.media[0]!.id, alt: '' },
      ],
    });
    expect(twice.statusCode).toBe(400);

    const both = await call('PATCH', `/feed/posts/${post.id}`, amara.token, {
      media: [{ mediaId: post.media[0]!.id, uploadId: photo.id, alt: '' }],
    });
    expect(both.statusCode).toBe(400);

    // No caption and no photos or videos left: nothing to share.
    const empty = await call('PATCH', `/feed/posts/${post.id}`, amara.token, { media: [] });
    expect(empty.statusCode).toBe(400);
    expect(errorOf(empty).details?.[0]?.field).toBe('caption');
    expect(await t.prisma.feedPhoto.count({ where: { postId: post.id } })).toBe(1);

    const video = await videoUpload(amara, 30);
    const reel = data<Post>(
      await call('POST', '/feed/reels', amara.token, {
        ...NEW_REEL,
        uploadId: video.id,
        caption: 'Bohr effect',
        startMs: 0,
        endMs: 20_000,
      }),
    );
    const onReel = await call('PATCH', `/feed/posts/${reel.id}`, amara.token, { media: [] });
    expect(onReel.statusCode).toBe(400);
    expect(errorOf(onReel).details?.[0]?.field).toBe('media');
  });

  it('mutes, unfollows, blocks and reports', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    await partners(amara, chidi);
    await trusted(amara);
    const post = await share(amara);

    expect((await call('PUT', `/feed/mutes/${amara.id}`, chidi.token)).statusCode).toBe(204);
    expect(await homeIds(chidi)).toEqual([]);
    const mutes = data<{ items: PersonView[] }>(await call('GET', '/feed/mutes', chidi.token));
    expect(mutes.items.map((item) => item.id)).toEqual([amara.id]);
    await call('DELETE', `/feed/mutes/${amara.id}`, chidi.token);
    expect(await homeIds(chidi)).toEqual([post.id]);

    expect((await call('PUT', `/feed/unfollows/${amara.id}`, chidi.token)).statusCode).toBe(204);
    expect(await homeIds(chidi)).toEqual([]);
    expect((await call('PUT', `/feed/unfollows/${amara.id}`, tunde.token)).statusCode).toBe(403);
    await call('DELETE', `/feed/unfollows/${amara.id}`, chidi.token);

    const report = { type: 'post', id: post.id, reason: 'liveExam' };
    expect((await call('POST', '/feed/reports', tunde.token, report)).statusCode).toBe(204);
    expect((await call('POST', '/feed/reports', tunde.token, report)).statusCode).toBe(204);
    expect(await t.prisma.feedReport.count({ where: { postId: post.id } })).toBe(1);
    expect((await call('POST', '/feed/reports', amara.token, report)).statusCode).toBe(403);

    await t.prisma.userBlock.create({
      data: { blockerId: tunde.id, blockedId: amara.id, source: 'PROFILE' },
    });
    expect(await homeIds(tunde)).toEqual([]);
    expect((await call('GET', `/feed/posts/${post.id}`, tunde.token)).statusCode).toBe(404);
    expect((await call('GET', `/feed/people/${amara.id}`, tunde.token)).statusCode).toBe(404);
  });

  it('shows profiles with followers, following and new posts since', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    await partners(amara, chidi);
    await partners(amara, tunde);
    await partners(chidi, tunde);
    await trusted(amara);
    await t.prisma.feedUnfollow.create({ data: { userId: tunde.id, partnerId: amara.id } });

    const since = new Date(Date.now() - 1000).toISOString();
    await share(amara);
    expect(data(await call('GET', `/feed/new?since=${since}`, chidi.token))).toEqual({ count: 1 });

    const profile = data<{
      postCount: number;
      followerCount: number;
      followingCount: number;
      followedByCount: number;
      joinedAt: string;
      person: PersonView;
    }>(await call('GET', `/feed/people/${amara.id}`, chidi.token));
    expect(profile).toMatchObject({
      person: { id: amara.id, fullName: 'Amara Nwosu', relationship: 'partner' },
      postCount: 2,
      followerCount: 1,
      followingCount: 2,
      followedByCount: 1,
    });
    const joined = await t.prisma.user.findUniqueOrThrow({
      where: { id: amara.id },
      select: { createdAt: true },
    });
    expect(profile.joinedAt).toBe(joined.createdAt.toISOString());
    const followers = data<{ items: PersonView[]; total: number }>(
      await call('GET', `/feed/people/${amara.id}/connections?kind=followers`, chidi.token),
    );
    expect(followers.items.map((item) => item.fullName)).toEqual(['Chidi Okafor']);
  });

  it('pages the feed with a cursor', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    await trusted(amara);
    for (let index = 0; index < 3; index += 1) await share(amara, { caption: `Post ${index}` });
    const first = data<Page>(await call('GET', '/feed?limit=2', chidi.token));
    expect(first.items.map((item) => item.caption)).toEqual(['Post 2', 'Post 1']);
    const next = data<Page>(
      await call('GET', `/feed?limit=2&cursor=${first.nextCursor}`, chidi.token),
    );
    expect(next.items.map((item) => item.caption)).toEqual(['Post 0']);
    expect(next.nextCursor).toBeNull();
    expect((await call('GET', '/feed?cursor=bm9wZQ', chidi.token)).statusCode).toBe(400);
  });
});
