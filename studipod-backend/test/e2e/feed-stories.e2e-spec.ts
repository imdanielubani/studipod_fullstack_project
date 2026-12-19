import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { FEED_STORY_RULES } from '../../src/modules/feed/feed.constants';
import { FeedStorySweeper } from '../../src/modules/feed/feed-story-sweeper.service';
import type { ObjectStorage } from '../../src/integrations/cloudflare-r2/object-storage';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

// Stories against the database: partners only, blocks, running out after 24 hours, who saw
// them, deleting, reporting, the daily limit, and admin Feed acting on reports.

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';
const HOUR = 3_600_000;
const SUPER = 'grace.hopper@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';

jest.setTimeout(180_000);

let t: TestApp;
let sessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
  origin = WEBAPP_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;

interface Person {
  id: string;
  email: string;
  token: string;
}
interface Story {
  id: string;
  ownerId: string;
  kind: string;
  url: string | null;
  text: string;
  isSeen: boolean;
  isMine: boolean;
  viewerCount: number | null;
  expiresAt: string;
}
interface TrayEntry {
  person: { id: string; fullName: string; initials: string };
  storyCount: number;
  hasUnseen: boolean;
}
interface Tray {
  mine: TrayEntry;
  people: TrayEntry[];
}

async function candidate(firstName: string, lastName: string, verified = true): Promise<Person> {
  const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;
  const user = await t.prisma.user.create({
    data: {
      email,
      firstName,
      lastName,
      emailVerifiedAt: verified ? new Date() : null,
      onboarding: {
        create: {
          answers: { exam: { exams: [{ examId: FRCA, month: null }] } },
          completedSteps: ['exam'],
          answeredSteps: ['exam'],
          finishedAt: new Date(),
        },
      },
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, email, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

/** An upload in the composer, as POST /feed/uploads leaves it, with its file in storage. */
async function upload(
  owner: Person,
  kind: 'PHOTO' | 'VIDEO' = 'PHOTO',
  durationSeconds: number | null = null,
): Promise<string> {
  const key = `feed/${owner.id}/${Math.random().toString(36).slice(2)}.${kind === 'PHOTO' ? 'jpg' : 'mp4'}`;
  const contentType = kind === 'PHOTO' ? 'image/jpeg' : 'video/mp4';
  await t.storage.putPrivateObject({ key, body: Buffer.from('file'), contentType });
  const row = await t.prisma.feedUpload.create({
    data: {
      ownerId: owner.id,
      kind,
      fileKey: key,
      contentType,
      fileName: kind === 'PHOTO' ? 'notes.jpg' : 'clip.mp4',
      sizeBytes: 4,
      width: 1080,
      height: 1920,
      durationSeconds,
    },
  });
  return row.id;
}

async function share(owner: Person, text?: string): Promise<Story> {
  const response = await call('POST', '/feed/stories', owner.token, {
    uploadId: await upload(owner),
    ...(text === undefined ? {} : { text }),
  });
  expect(response.statusCode).toBe(201);
  return data<Story>(response);
}

const tray = async (viewer: Person) => data<Tray>(await call('GET', '/feed/stories', viewer.token));
/** The worker's hourly sweep, run against the test database and storage. */
const sweep = () => new FeedStorySweeper(t.prisma, t.storage as unknown as ObjectStorage).sweep();
const storiesOf = (viewer: Person, owner: Person) =>
  call('GET', `/feed/people/${owner.id}/stories`, viewer.token);

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
});

afterAll(async () => {
  await t.app.close();
});

let sarah: Person;
let tobi: Person;
let amara: Person;
let lin: Person;

beforeEach(async () => {
  await resetState(t);
  sarah = await candidate('Sarah', 'Kelly');
  tobi = await candidate('Tobi', 'Okonkwo');
  amara = await candidate('Amara', 'Obi');
  lin = await candidate('Lin', 'Chen');
  await partners(sarah, tobi);
  await partners(sarah, amara);
});

describe('Sharing', () => {
  it('shares a photo for 24 hours and uses up the upload', async () => {
    const story = await share(sarah, '  Day 12 of revision  ');
    expect(story).toMatchObject({
      ownerId: sarah.id,
      kind: 'photo',
      text: 'Day 12 of revision',
      isMine: true,
      isSeen: true,
      viewerCount: 0,
    });
    expect(story.url).toContain('feed/');
    const hours = (new Date(story.expiresAt).getTime() - Date.now()) / HOUR;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
    expect(await t.prisma.feedUpload.count({ where: { ownerId: sarah.id } })).toBe(0);
  });

  it('refuses a used upload, someone else’s upload and a video over a minute', async () => {
    const uploadId = await upload(sarah);
    expect((await call('POST', '/feed/stories', sarah.token, { uploadId })).statusCode).toBe(201);
    const again = await call('POST', '/feed/stories', sarah.token, { uploadId });
    expect(again.statusCode).toBe(400);
    expect(errorOf(again).code).toBe('feed.upload_not_found');
    const theirs = await call('POST', '/feed/stories', sarah.token, {
      uploadId: await upload(tobi),
    });
    expect(errorOf(theirs).code).toBe('feed.upload_not_found');
    const long = await call('POST', '/feed/stories', sarah.token, {
      uploadId: await upload(sarah, 'VIDEO', FEED_STORY_RULES.videoMaxSeconds + 1),
    });
    expect(long.statusCode).toBe(400);
    expect(errorOf(long)).toMatchObject({ code: 'feed.video_too_long', meta: { maxSeconds: 60 } });
    const tooMuch = await call('POST', '/feed/stories', sarah.token, {
      uploadId: await upload(sarah),
      text: 'x'.repeat(FEED_STORY_RULES.textMax + 1),
    });
    expect(tooMuch.statusCode).toBe(400);
  });

  it('needs a confirmed email and posting not paused', async () => {
    const unverified = await candidate('Uma', 'Patel', false);
    const response = await call('POST', '/feed/stories', unverified.token, {
      uploadId: await upload(unverified),
    });
    expect(response.statusCode).toBe(403);
    expect(errorOf(response).code).toBe('feed.email_not_verified');

    await t.prisma.feedPostingPause.create({
      data: { userId: sarah.id, reason: 'Spam', until: new Date(Date.now() + 24 * HOUR) },
    });
    const paused = await call('POST', '/feed/stories', sarah.token, {
      uploadId: await upload(sarah),
    });
    expect(errorOf(paused).code).toBe('feed.posting_paused');
  });

  it('stops at the daily limit, deleted stories included', async () => {
    const now = Date.now();
    await t.prisma.feedStory.createMany({
      data: Array.from({ length: FEED_STORY_RULES.maxPerDay }, (_, index) => ({
        ownerId: sarah.id,
        kind: 'PHOTO' as const,
        fileKey: `feed/${sarah.id}/${index}.jpg`,
        contentType: 'image/jpeg',
        sizeBytes: 4,
        createdAt: new Date(now - index * 60_000),
        expiresAt: new Date(now - index * 60_000 + 24 * HOUR),
      })),
    });
    const response = await call('POST', '/feed/stories', sarah.token, {
      uploadId: await upload(sarah),
    });
    expect(response.statusCode).toBe(429);
    expect(errorOf(response)).toMatchObject({
      code: 'feed.too_many_stories',
      meta: { max: FEED_STORY_RULES.maxPerDay },
    });
  });
});

describe('Who sees stories', () => {
  it('shows a partner’s stories in the tray, unseen first, and to nobody else', async () => {
    await share(tobi, 'Tobi one');
    await share(amara, 'Amara one');
    await share(lin, 'Lin is not a partner');

    const mine = await tray(sarah);
    expect(mine.mine).toMatchObject({ person: { id: sarah.id }, storyCount: 0, hasUnseen: false });
    expect(mine.people.map((entry) => entry.person.fullName)).toEqual([
      'Amara Obi',
      'Tobi Okonkwo',
    ]);
    expect(mine.people.every((entry) => entry.hasUnseen)).toBe(true);

    const tobiStories = data<{ stories: Story[] }>(await storiesOf(sarah, tobi)).stories;
    expect(tobiStories.map((story) => story.text)).toEqual(['Tobi one']);
    expect(tobiStories[0]).toMatchObject({ isSeen: false, isMine: false, viewerCount: null });

    // Seen ones go grey and to the back.
    const seen = await call('PUT', `/feed/stories/${tobiStories[0]!.id}/view`, sarah.token);
    expect(seen.statusCode).toBe(204);
    const after = await tray(sarah);
    expect(after.people.map((entry) => [entry.person.fullName, entry.hasUnseen])).toEqual([
      ['Amara Obi', true],
      ['Tobi Okonkwo', false],
    ]);

    // Not partners: a 404, never the stories.
    const stranger = await storiesOf(sarah, lin);
    expect(stranger.statusCode).toBe(404);
    expect(errorOf(stranger).code).toBe('feed.not_found');
    expect((await storiesOf(lin, tobi)).statusCode).toBe(404);
    expect((await tray(lin)).people).toEqual([]);
    const linStory = (await t.prisma.feedStory.findFirstOrThrow({ where: { ownerId: lin.id } })).id;
    expect((await call('PUT', `/feed/stories/${linStory}/view`, sarah.token)).statusCode).toBe(404);
  });

  it('hides stories both ways across a block', async () => {
    await share(tobi);
    await share(sarah);
    await t.prisma.userBlock.create({
      data: { blockerId: sarah.id, blockedId: tobi.id, source: 'PROFILE' },
    });
    expect((await tray(sarah)).people).toEqual([]);
    expect((await tray(tobi)).people).toEqual([]);
    expect((await storiesOf(sarah, tobi)).statusCode).toBe(404);
    expect((await storiesOf(tobi, sarah)).statusCode).toBe(404);
  });

  it('leaves muted partners out of the tray but keeps them on the profile', async () => {
    await share(tobi);
    await t.prisma.feedMute.create({ data: { userId: sarah.id, mutedId: tobi.id } });
    expect((await tray(sarah)).people).toEqual([]);
    expect((await storiesOf(sarah, tobi)).statusCode).toBe(200);
  });

  it('shows the ring on a partner’s profile only', async () => {
    await share(tobi);
    const profile = data<{ storyCount: number; hasUnseenStory: boolean }>(
      await call('GET', `/feed/people/${tobi.id}`, sarah.token),
    );
    expect(profile).toMatchObject({ storyCount: 1, hasUnseenStory: true });
    await partners(lin, amara);
    const notPartner = data<{ storyCount: number; hasUnseenStory: boolean }>(
      await call('GET', `/feed/people/${tobi.id}`, lin.token),
    );
    expect(notPartner).toMatchObject({ storyCount: 0, hasUnseenStory: false });
  });

  it('stops showing a story after 24 hours and the sweep deletes it with its file', async () => {
    const story = await share(tobi);
    const key = (await t.prisma.feedStory.findUniqueOrThrow({ where: { id: story.id } })).fileKey;
    expect(t.storage.privateObjects.has(key)).toBe(true);
    await t.prisma.feedStory.update({
      where: { id: story.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await tray(sarah)).people).toEqual([]);
    expect(data<{ stories: Story[] }>(await storiesOf(sarah, tobi)).stories).toEqual([]);
    expect((await call('PUT', `/feed/stories/${story.id}/view`, sarah.token)).statusCode).toBe(404);

    await sweep();
    expect(await t.prisma.feedStory.count({ where: { id: story.id } })).toBe(0);
    expect(t.storage.privateObjects.has(key)).toBe(false);
  });

  it('keeps a run-out story with reports waiting for admin Feed, up to 7 days', async () => {
    const story = await share(tobi);
    await call('POST', '/feed/reports', sarah.token, {
      type: 'story',
      id: story.id,
      reason: 'spam',
    });
    await t.prisma.feedStory.update({
      where: { id: story.id },
      data: { expiresAt: new Date(Date.now() - HOUR) },
    });
    await sweep();
    expect(await t.prisma.feedStory.count({ where: { id: story.id } })).toBe(1);
    await t.prisma.feedStory.update({
      where: { id: story.id },
      data: { expiresAt: new Date(Date.now() - 8 * 24 * HOUR) },
    });
    await sweep();
    expect(await t.prisma.feedStory.count({ where: { id: story.id } })).toBe(0);
  });
});

describe('Views, deleting and reporting', () => {
  it('lists who saw the owner’s story, and only to the owner', async () => {
    const story = await share(sarah);
    for (const viewer of [tobi, amara, tobi]) {
      expect((await call('PUT', `/feed/stories/${story.id}/view`, viewer.token)).statusCode).toBe(
        204,
      );
    }
    // The owner opening it isn't counted.
    await call('PUT', `/feed/stories/${story.id}/view`, sarah.token);
    const viewers = data<{ items: { person: { id: string } }[]; total: number }>(
      await call('GET', `/feed/stories/${story.id}/viewers`, sarah.token),
    );
    expect(viewers.total).toBe(2);
    expect(viewers.items.map((row) => row.person.id).sort()).toEqual([tobi.id, amara.id].sort());
    const own = data<{ stories: Story[] }>(await storiesOf(sarah, sarah)).stories;
    expect(own[0]?.viewerCount).toBe(2);
    expect((await call('GET', `/feed/stories/${story.id}/viewers`, tobi.token)).statusCode).toBe(
      404,
    );

    // A block takes them out of the list.
    await t.prisma.userBlock.create({
      data: { blockerId: amara.id, blockedId: sarah.id, source: 'PROFILE' },
    });
    const after = data<{ total: number }>(
      await call('GET', `/feed/stories/${story.id}/viewers`, sarah.token),
    );
    expect(after.total).toBe(1);
  });

  it('deletes only the owner’s story, with its file', async () => {
    const story = await share(sarah);
    const key = (await t.prisma.feedStory.findUniqueOrThrow({ where: { id: story.id } })).fileKey;
    expect((await call('DELETE', `/feed/stories/${story.id}`, tobi.token)).statusCode).toBe(404);
    expect((await call('DELETE', `/feed/stories/${story.id}`, sarah.token)).statusCode).toBe(204);
    expect(t.storage.privateObjects.has(key)).toBe(false);
    expect((await tray(tobi)).people).toEqual([]);
  });

  it('reports a partner’s story once; never your own or one you can’t see', async () => {
    const story = await share(tobi);
    const report = () =>
      call('POST', '/feed/reports', sarah.token, {
        type: 'story',
        id: story.id,
        reason: 'liveExam',
        note: 'Exam questions',
      });
    expect((await report()).statusCode).toBe(204);
    expect((await report()).statusCode).toBe(204);
    const rows = await t.prisma.feedReport.findMany({ where: { storyId: story.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      targetType: 'STORY',
      reason: 'Sharing questions from a live exam',
    });

    const own = await call('POST', '/feed/reports', tobi.token, {
      type: 'story',
      id: story.id,
      reason: 'spam',
    });
    expect(own.statusCode).toBe(403);
    expect(errorOf(own).code).toBe('feed.not_allowed');
    const stranger = await call('POST', '/feed/reports', lin.token, {
      type: 'story',
      id: story.id,
      reason: 'spam',
    });
    expect(stranger.statusCode).toBe(404);
  });
});

describe('Admin Feed', () => {
  interface AdminStory {
    id: string;
    number: string;
    status: string;
    reports: number;
    owner: { fullName: string };
    report: { reason: string } | null;
    history: { title: string }[];
  }

  async function adminToken(): Promise<string> {
    await seedAdministrator(t, {
      email: SUPER,
      password: PASSWORD,
      firstName: 'Grace',
      lastName: 'Hopper',
    });
    const challenge = await call(
      'POST',
      '/admin/auth/sign-in',
      undefined,
      { email: SUPER, password: PASSWORD },
      DASHBOARD_ORIGIN,
    );
    const verified = await call(
      'POST',
      '/admin/auth/sign-in/verify',
      undefined,
      {
        challengeId: data<{ challengeId: string }>(challenge).challengeId,
        code: t.email.lastCodeFor(SUPER),
      },
      DASHBOARD_ORIGIN,
    );
    return data<{ accessToken: string }>(verified).accessToken;
  }

  function actionCode(): string {
    const code = t.email
      .to(SUPER)
      .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
      .filter((value): value is string => value !== undefined)
      .at(-1);
    if (!code) throw new Error('No confirmation code was emailed');
    return code;
  }

  it('lists reported stories, removes one with the emailed code and restores it', async () => {
    await t.prisma.$executeRawUnsafe('ALTER SEQUENCE feed_stories_number_seq RESTART WITH 12');
    const token = await adminToken();
    const admin = (method: Method, path: string, body?: object) =>
      call(method, `/admin/feed${path}`, token, body, DASHBOARD_ORIGIN);
    const story = await share(tobi, 'Exam answers here');
    await share(amara);
    await call('POST', '/feed/reports', sarah.token, {
      type: 'story',
      id: story.id,
      reason: 'liveExam',
    });

    const page = data<{ items: AdminStory[]; counts: Record<string, number> }>(
      await admin('GET', '/stories?tab=reported'),
    );
    expect(page.counts).toEqual({ all: 2, reported: 1, removed: 0 });
    expect(page.items[0]).toMatchObject({
      number: 'STORY-12',
      status: 'reported',
      reports: 1,
      owner: { fullName: 'Tobi Okonkwo' },
      report: { reason: 'Sharing questions from a live exam' },
    });
    expect(JSON.stringify(page)).not.toContain('Sarah');
    expect(data<{ waiting: number }>(await admin('GET', '/summary')).waiting).toBe(1);

    const asked = await admin('POST', `/stories/${story.id}/remove`, {
      reason: 'Shares live exam questions.',
    });
    expect(asked.statusCode).toBe(200);
    const { challenge } = data<{ challenge: { challengeId: string } }>(asked);
    const done = await admin('POST', `/challenges/${challenge.challengeId}/confirm`, {
      code: actionCode(),
    });
    expect(done.statusCode).toBe(200);
    expect(data<{ area: string }>(done)).toEqual({ area: 'stories', id: story.id });

    // Gone for everyone, the owner too.
    expect(data<{ stories: Story[] }>(await storiesOf(sarah, tobi)).stories).toEqual([]);
    expect(data<{ stories: Story[] }>(await storiesOf(tobi, tobi)).stories).toEqual([]);
    const types = async (person: Person) =>
      (await t.prisma.notification.findMany({ where: { userId: person.id } })).map(
        (row) => row.type,
      );
    expect(await types(tobi)).toEqual(['feed.removed']);
    expect(await types(sarah)).toEqual(['feed.report-reviewed']);

    const item = data<AdminStory>(await admin('GET', `/stories/${story.id}`));
    expect(item.status).toBe('removed');
    expect(item.history.map((line) => line.title)).toEqual([
      'Story shared',
      'Reported by 1 person',
      'Removed by Grace Hopper',
    ]);
    const activity = data<{ items: { action: string; target: string; link: unknown }[] }>(
      await admin('GET', '/activity?tab=stories'),
    );
    expect(activity.items[0]).toMatchObject({
      action: 'Removed story',
      target: 'STORY-12',
      link: { area: 'stories', id: story.id },
    });

    const restored = await admin('POST', `/stories/${story.id}/restore`, {
      reason: 'Looked again.',
    });
    expect(restored.statusCode).toBe(200);
    expect(data<{ stories: Story[] }>(await storiesOf(sarah, tobi)).stories).toHaveLength(1);
    const twice = await admin('POST', `/stories/${story.id}/restore`, { reason: 'Again.' });
    expect(twice.statusCode).toBe(409);
  });

  it('dismisses reports and won’t bring back a story that ran out', async () => {
    const token = await adminToken();
    const admin = (method: Method, path: string, body?: object) =>
      call(method, `/admin/feed${path}`, token, body, DASHBOARD_ORIGIN);
    const story = await share(tobi);
    await call('POST', '/feed/reports', sarah.token, {
      type: 'story',
      id: story.id,
      reason: 'spam',
    });
    const dismissed = await admin('POST', `/stories/${story.id}/dismiss`, {
      reason: 'Not against the rules.',
    });
    expect(dismissed.statusCode).toBe(200);
    expect((await admin('POST', `/stories/${story.id}/dismiss`, { reason: 'x' })).statusCode).toBe(
      409,
    );

    await t.prisma.feedStory.update({
      where: { id: story.id },
      data: { status: 'REMOVED', expiresAt: new Date(Date.now() - HOUR) },
    });
    const late = await admin('POST', `/stories/${story.id}/restore`, { reason: 'Looked again.' });
    expect(late.statusCode).toBe(409);
    expect(errorOf(late).code).toBe('feed.invalid_state');
    expect((await admin('GET', '/stories/nope')).statusCode).toBe(404);
  });
});
