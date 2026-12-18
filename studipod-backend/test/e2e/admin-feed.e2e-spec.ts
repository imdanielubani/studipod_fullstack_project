import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { NotificationDispatcher } from '../../src/modules/notifications/notification-dispatcher.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_PRIVATE_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

// Sidebar › Feed against the database: the lists, hiding and removing, held first posts,
// decisions on reports, photos, pauses on posting, Activity, and the notices people get.
// Posts are made directly in the database: candidates can't post from the webapp yet.

const API = '/api/v1';
const SUPER = 'grace.hopper@studipod.com';
const VIEWER = 'dorothy.vaughan@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

jest.setTimeout(180_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
  origin = DASHBOARD_ORIGIN,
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
  response.json<{ error: { code: string; details?: { field: string }[] } }>().error;

interface Person {
  id: string;
  email: string;
  token: string;
}
interface Challenge {
  challengeId: string;
  maskedEmail: string;
}
interface ContentItem {
  id: string;
  number: string;
  status: string;
  sharedWith: string;
  reports: number;
  isOverdue: boolean;
  commentsOff: boolean;
  author: { id: string; fullName: string; exam: string; earlierReports: number; posts: number };
  report: { reason: string; notes: string[] } | null;
  moderation: { by: string; reason: string } | null;
  decision: { kind: string; label: string; toldAuthor: boolean } | null;
  history: { title: string; detail: string }[];
}
interface Page<T> {
  items: T[];
  total: number;
  counts: Record<string, number>;
  totalInArea: number;
  stats: Record<string, number>;
}
interface Activity {
  action: string;
  admin: string;
  target: string;
  person: string;
  reason: string;
  detail: string | null;
  told: string | null;
  confirmedWithCode: boolean;
  link: { area: string; id: string } | null;
}

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;
  const user = await t.prisma.user.create({
    data: { email, firstName, lastName, emailVerifiedAt: new Date() },
  });
  await t.prisma.candidateOnboarding.create({
    data: { userId: user.id, answers: { exam: { exams: [{ examId: FRCA }] } }, completedSteps: [] },
  });
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  return { id: user.id, email, token };
}

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: PASSWORD,
  });
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  return data<{ accessToken: string }>(verified).accessToken;
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return role.key;
}

async function admin(email: string, firstName: string, lastName: string, roles?: string[]) {
  await seedAdministrator(t, {
    email,
    password: PASSWORD,
    firstName,
    lastName,
    ...(roles ? { roles } : {}),
  });
  return signIn(email);
}

/** The newest confirmation code emailed to an administrator. */
function actionCode(email: string): string {
  const code = t.email
    .to(email)
    .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
    .filter((value): value is string => value !== undefined)
    .at(-1);
  if (!code) throw new Error(`No confirmation code was emailed to ${email}`);
  return code;
}

async function confirm(token: string, response: LightMyRequestResponse) {
  expect(response.statusCode).toBe(200);
  const { challenge } = data<{ challenge: Challenge }>(response);
  return call('POST', `/admin/feed/challenges/${challenge.challengeId}/confirm`, token, {
    code: actionCode(SUPER),
  });
}

async function post(
  author: Person,
  text: string,
  options: {
    kind?: 'POST' | 'REEL';
    status?: 'LIVE' | 'HELD';
    exam?: boolean;
    at?: Date;
    photos?: number;
  } = {},
) {
  return t.prisma.feedPost.create({
    data: {
      kind: options.kind ?? 'POST',
      authorId: author.id,
      category: options.kind === 'REEL' ? null : 'QUESTION',
      text,
      audience: options.exam ? 'EXAM' : 'EVERYONE',
      examId: options.exam ? FRCA : null,
      durationSeconds: options.kind === 'REEL' ? 58 : null,
      status: options.status ?? 'LIVE',
      createdAt: options.at ?? new Date(),
      photos: {
        create: Array.from({ length: options.photos ?? 0 }, (_, index) => ({
          position: index + 1,
          fileKey: `feed/${author.id}/${index}.jpg`,
          fileName: `ward-list-${index + 1}.jpg`,
          sizeBytes: 2_200_000,
          status: options.status ?? 'LIVE',
        })),
      },
    },
    include: { photos: true },
  });
}

async function report(
  reporter: Person,
  target: { postId?: string; commentId?: string; photoId?: string },
  reason: string,
  at = new Date(),
) {
  await t.prisma.feedReport.create({
    data: {
      targetType: target.postId ? 'POST' : target.commentId ? 'COMMENT' : 'PHOTO',
      ...target,
      reporterId: reporter.id,
      reason,
      note: `About ${reason.toLowerCase()}`,
      createdAt: at,
    },
  });
}

const notices = (person: Person) =>
  t.prisma.notification.findMany({ where: { userId: person.id }, orderBy: { createdAt: 'asc' } });

async function inbox(person: Person) {
  const response = await call('GET', '/notifications', person.token, undefined, WEBAPP_ORIGIN);
  return data<{ items: { type: string; title: string; body: string; href: string }[] }>(response)
    .items;
}

/** Sends the email of the newest notice of this kind, as the worker would. */
async function sendEmail(person: Person, key: string) {
  const notice = await t.prisma.notification.findFirstOrThrow({
    where: { userId: person.id, type: key },
    orderBy: { createdAt: 'desc' },
  });
  await t.app
    .get(NotificationDispatcher)
    .deliver(
      { key, userId: person.id, ref: notice.data as Record<string, string>, channel: 'email' },
      true,
    );
  return t.email.to(person.email).at(-1);
}

const activity = async (token: string, query = '') =>
  data<Page<Activity>>(await call('GET', `/admin/feed/activity?when=year${query}`, token));

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
});

afterAll(async () => {
  await t.app.close();
});

let token: string;
let sarah: Person;
let tobi: Person;
let amara: Person;

beforeEach(async () => {
  await resetState(t);
  await t.prisma.$executeRawUnsafe('ALTER SEQUENCE feed_posts_number_seq RESTART WITH 3121');
  await t.prisma.$executeRawUnsafe('ALTER SEQUENCE feed_comments_number_seq RESTART WITH 8841');
  await t.prisma.$executeRawUnsafe('ALTER SEQUENCE feed_photos_number_seq RESTART WITH 5530');
  token = await admin(SUPER, 'Grace', 'Hopper');
  sarah = await candidate('Sarah', 'Kelly');
  tobi = await candidate('Tobi', 'Okonkwo');
  amara = await candidate('Amara', 'Obi');
});

describe('Permissions', () => {
  it('needs feed.view to read and feed.act to change', async () => {
    const live = await post(sarah, 'Notes on cardiac physiology');
    const viewer = await admin(VIEWER, 'Dorothy', 'Vaughan', [
      await roleWith('feed-viewer', ['feed.view']),
    ]);
    expect((await call('GET', '/admin/feed/content?kind=post', viewer)).statusCode).toBe(200);
    const hide = await call('POST', `/admin/feed/content/${live.id}/hide`, viewer, {
      reason: 'Spam',
    });
    expect(hide.statusCode).toBe(403);
    expect((await call('GET', '/admin/feed/summary')).statusCode).toBe(401);
  });
});

describe('Lists', () => {
  it('pages posts with tabs, search, filters and stats', async () => {
    const first = await post(sarah, 'Anyone have the cardiac physiology notes?', { exam: true });
    await post(tobi, 'My first post', { status: 'HELD' });
    await post(sarah, 'Old pharmacology tip', { at: new Date(Date.now() - 10 * DAY) });
    await post(tobi, 'A reel about the viva', { kind: 'REEL' });
    await report(
      amara,
      { postId: first.id },
      'Sharing exam answers',
      new Date(Date.now() - 5 * HOUR),
    );
    await report(tobi, { postId: first.id }, 'Sharing exam answers');

    const page = data<Page<ContentItem>>(await call('GET', '/admin/feed/content?kind=post', token));
    expect(page.total).toBe(3);
    expect(page.totalInArea).toBe(3);
    expect(page.counts).toEqual({ all: 3, reported: 1, held: 1, hidden: 0, removed: 0 });
    expect(page.stats).toEqual({ thisWeek: 2, reported: 1, held: 1, overdue: 1 });
    const reported = page.items.find((item) => item.id === first.id);
    expect(reported).toMatchObject({
      number: 'POST-3121',
      status: 'reported',
      sharedWith: 'Final FRCA',
      reports: 2,
      isOverdue: true,
      author: { fullName: 'Sarah Kelly', exam: 'Final FRCA', earlierReports: 0, posts: 2 },
      report: { reason: 'Sharing exam answers' },
    });

    const search = async (query: string) =>
      data<Page<ContentItem>>(await call('GET', `/admin/feed/content?kind=post&${query}`, token));
    expect((await search('q=sarah%20kelly')).total).toBe(2);
    expect((await search('q=POST-3121')).items.map((item) => item.id)).toEqual([first.id]);
    expect((await search(`sharedWith=${FRCA}`)).total).toBe(1);
    expect((await search('sharedWith=everyone&posted=week')).total).toBe(1);
    expect((await search('tab=held')).items[0]?.status).toBe('held');
    expect((await search('page=2&pageSize=2')).items).toHaveLength(1);

    const reels = data<Page<ContentItem>>(
      await call('GET', '/admin/feed/content?kind=reel', token),
    );
    expect(reels.total).toBe(1);
    expect(data<{ waiting: number }>(await call('GET', '/admin/feed/summary', token))).toEqual({
      waiting: 2,
    });
    const filters = data<{ exams: { id: string; name: string }[] }>(
      await call('GET', '/admin/feed/filters', token),
    );
    expect(filters.exams).toEqual([{ id: FRCA, name: 'Final FRCA' }]);
  });

  it('rejects unknown tabs and filters', async () => {
    const response = await call('GET', '/admin/feed/content?kind=story&tab=new', token);
    expect(response.statusCode).toBe(400);
    expect(
      errorOf(response)
        .details?.map((detail) => detail.field)
        .sort(),
    ).toEqual(['kind', 'tab']);
  });

  it('lists comments and photos with their own tabs', async () => {
    const withPhotos = await post(sarah, 'My revision wall', { photos: 2 });
    await t.prisma.feedPhoto.update({
      where: { id: withPhotos.photos[0]!.id },
      data: { description: 'A wall of sticky notes' },
    });
    const comment = await t.prisma.feedComment.create({
      data: { postId: withPhotos.id, authorId: tobi.id, text: 'Buy answers at my link' },
    });
    await report(amara, { commentId: comment.id }, 'Spam');

    const comments = data<Page<{ number: string; status: string; onOwner: string }>>(
      await call('GET', '/admin/feed/comments?where=post', token),
    );
    expect(comments.counts).toEqual({ all: 1, reported: 1, removed: 0 });
    expect(comments.items[0]).toMatchObject({
      number: 'COMMENT-8841',
      status: 'reported',
      onOwner: 'Sarah Kelly',
    });
    expect(
      data<Page<unknown>>(await call('GET', '/admin/feed/comments?where=reel', token)).total,
    ).toBe(0);

    const photos = data<
      Page<{ number: string; ofPhotos: number; postNumber: string; kind: string; url: string }>
    >(await call('GET', '/admin/feed/photos', token));
    expect(photos.counts).toEqual({ all: 2, reported: 0, noDescription: 1, removed: 0 });
    expect(photos.stats.noDescription).toBe(1);
    expect(photos.items[0]).toMatchObject({ ofPhotos: 2, postNumber: 'POST-3121', kind: 'photo' });
    expect(photos.items[0]!.url).toMatch(new RegExp(`^${TEST_PRIVATE_URL}/feed/`));
  });

  it('gives moderators short-lived links to photos and the reel video', async () => {
    const withPhotos = await post(sarah, 'Revision wall', { photos: 2 });
    const reel = await t.prisma.feedPost.create({
      data: {
        kind: 'REEL',
        authorId: sarah.id,
        text: 'Bohr effect in a minute',
        audience: 'EVERYONE',
        status: 'LIVE',
        durationSeconds: 42,
        videoKey: `feed/${sarah.id}/clip.mp4`,
        videoContentType: 'video/mp4',
        posterKey: `feed/${sarah.id}/clip-cover.jpg`,
        trimStartMs: 5000,
        trimEndMs: 47000,
      },
    });

    const item = data<{ media: { kind: string; url: string; isRemoved: boolean }[] }>(
      await call('GET', `/admin/feed/content/${withPhotos.id}`, token),
    );
    expect(item.media.map((media) => media.kind)).toEqual(['photo', 'photo']);
    expect(item.media[0]!.url).toContain(`${TEST_PRIVATE_URL}/feed/${sarah.id}/0.jpg`);
    expect(item.media[0]!.isRemoved).toBe(false);

    const video = data<{
      video: { url: string; posterUrl: string; startMs: number; endMs: number };
    }>(await call('GET', `/admin/feed/content/${reel.id}`, token)).video;
    expect(video).toMatchObject({ startMs: 5000, endMs: 47000 });
    expect(video.url).toContain(`${TEST_PRIVATE_URL}/feed/${sarah.id}/clip.mp4`);
    expect(video.posterUrl).toContain('clip-cover.jpg');
  });
});

describe('Posts and reels', () => {
  it('hides and unhides, tells the author, closes reports and tells the reporters', async () => {
    const live = await post(sarah, 'Selling answers, DM me');
    await report(amara, { postId: live.id }, 'Selling exam answers');

    const missing = await call('POST', `/admin/feed/content/${live.id}/hide`, token, {});
    expect(missing.statusCode).toBe(400);
    expect(errorOf(missing).details?.[0]?.field).toBe('reason');

    const hidden = await call('POST', `/admin/feed/content/${live.id}/hide`, token, {
      reason: 'Sells exam answers.',
    });
    expect(hidden.statusCode).toBe(200);
    expect(data(hidden)).toEqual({ area: 'posts', id: live.id });

    const item = data<ContentItem>(await call('GET', `/admin/feed/content/${live.id}`, token));
    expect(item).toMatchObject({
      status: 'hidden',
      moderation: { by: 'Grace Hopper', reason: 'Sells exam answers.' },
    });
    expect(item.history.map((line) => line.title)).toEqual([
      'Post shared',
      'Reported by 1 person',
      'Hidden by Grace Hopper',
    ]);
    expect((await inbox(sarah))[0]).toMatchObject({
      type: 'feed.hidden',
      title: 'Your post is hidden',
      body: 'Only you can see it now. Reason: Sells exam answers.',
      href: '/feed',
    });
    expect((await inbox(amara))[0]).toMatchObject({
      type: 'feed.report-reviewed',
      body: 'Thanks for telling us. We hid it from the feed.',
    });

    const again = await call('POST', `/admin/feed/content/${live.id}/hide`, token, {
      reason: 'Again',
    });
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('feed.invalid_state');

    const unhidden = await call('POST', `/admin/feed/content/${live.id}/unhide`, token, {
      reason: 'Reviewed again',
    });
    expect(unhidden.statusCode).toBe(200);
    const back = data<ContentItem>(await call('GET', `/admin/feed/content/${live.id}`, token));
    expect(back).toMatchObject({ status: 'live', moderation: null });
    expect((await notices(sarah)).map((notice) => notice.type)).toEqual([
      'feed.hidden',
      'feed.restored',
    ]);
  });

  it('removes only with the emailed code, then emails the author why', async () => {
    const live = await post(sarah, 'Exam paper photos');
    const asked = await call('POST', `/admin/feed/content/${live.id}/remove`, token, {
      reason: 'Shares a live exam paper.',
    });
    expect(asked.statusCode).toBe(200);
    expect(data<{ challenge: Challenge }>(asked).challenge.maskedEmail).toContain('@');
    expect((await t.prisma.feedPost.findUniqueOrThrow({ where: { id: live.id } })).status).toBe(
      'LIVE',
    );

    const wrong = await call(
      'POST',
      `/admin/feed/challenges/${data<{ challenge: Challenge }>(asked).challenge.challengeId}/confirm`,
      token,
      { code: actionCode(SUPER) === '000000' ? '111111' : '000000' },
    );
    expect(wrong.statusCode).toBe(400);

    const done = await call(
      'POST',
      `/admin/feed/challenges/${data<{ challenge: Challenge }>(asked).challenge.challengeId}/confirm`,
      token,
      { code: actionCode(SUPER) },
    );
    expect(done.statusCode).toBe(200);
    expect((await t.prisma.feedPost.findUniqueOrThrow({ where: { id: live.id } })).status).toBe(
      'REMOVED',
    );
    const email = await sendEmail(sarah, 'feed.removed');
    expect(email?.subject).toBe('We removed your post');
    expect(email?.text).toContain('Reason: Shares a live exam paper.');

    const [entry] = (await activity(token)).items;
    expect(entry).toMatchObject({
      action: 'Removed post',
      admin: 'Grace Hopper',
      target: 'POST-3121',
      person: 'Sarah Kelly',
      told: 'by email and in the app',
      confirmedWithCode: true,
      link: { area: 'posts', id: live.id },
    });
  });

  it('approves or declines first posts held for review, with their photos', async () => {
    const held = await post(tobi, 'My first post', { status: 'HELD', photos: 1 });
    const second = await post(amara, 'Also my first', { status: 'HELD' });
    const approved = await call('POST', `/admin/feed/content/${held.id}/approve`, token, {});
    expect(approved.statusCode).toBe(200);
    expect((await t.prisma.feedPhoto.findFirstOrThrow({ where: { postId: held.id } })).status).toBe(
      'LIVE',
    );
    expect((await inbox(tobi))[0]?.title).toBe('Your post is live');

    const declined = await call('POST', `/admin/feed/content/${second.id}/decline`, token, {
      reason: 'Advertises a paid course.',
    });
    expect(declined.statusCode).toBe(200);
    const item = data<ContentItem>(await call('GET', `/admin/feed/content/${second.id}`, token));
    expect(item.status).toBe('removed');
    expect(item.history.map((line) => line.title)).toEqual([
      'Post held for review',
      'Declined by Grace Hopper',
    ]);
  });

  it('turns comments off and on without a reason', async () => {
    const live = await post(sarah, 'Thread about the viva');
    expect(
      (await call('POST', `/admin/feed/content/${live.id}/comments-off`, token, {})).statusCode,
    ).toBe(200);
    expect(
      (await t.prisma.feedPost.findUniqueOrThrow({ where: { id: live.id } })).commentsOff,
    ).toBe(true);
    expect(
      (await call('POST', `/admin/feed/content/${live.id}/comments-on`, token, {})).statusCode,
    ).toBe(200);
    expect((await inbox(sarah)).map((notice) => notice.title)).toEqual([
      'Comments turned on',
      'Comments turned off',
    ]);
  });

  it('does not find a reel asked for as a post', async () => {
    const reel = await post(sarah, 'Viva tips', { kind: 'REEL' });
    expect((await call('GET', `/admin/feed/content/${reel.id}?kind=post`, token)).statusCode).toBe(
      404,
    );
    expect((await call('GET', '/admin/feed/content/not-an-id', token)).statusCode).toBe(404);
  });
});

describe('Decisions', () => {
  it('removes a reported comment and pauses its author, telling everyone', async () => {
    const live = await post(sarah, 'Study plan for March');
    const comment = await t.prisma.feedComment.create({
      data: { postId: live.id, authorId: tobi.id, text: 'You will fail anyway' },
    });
    await report(amara, { commentId: comment.id }, 'Harassment');
    await report(sarah, { commentId: comment.id }, 'Harassment');

    const asked = await call('POST', `/admin/feed/comments/${comment.id}/decision`, token, {
      decision: 'removeAndPause',
      tellAuthor: true,
      reason: 'Harassment of another candidate.',
    });
    const done = await confirm(token, asked);
    expect(done.statusCode).toBe(200);

    const view = data<{
      status: string;
      decision: { label: string; toldAuthor: boolean };
      isOverdue: boolean;
    }>(await call('GET', `/admin/feed/comments/${comment.id}`, token));
    expect(view).toMatchObject({
      status: 'removed',
      decision: { label: 'Remove comment and pause posting for 7 days', toldAuthor: true },
    });
    const pause = await t.prisma.feedPostingPause.findFirstOrThrow({ where: { userId: tobi.id } });
    expect(Math.round((pause.until.getTime() - pause.startsAt.getTime()) / DAY)).toBe(7);
    expect((await notices(tobi)).map((notice) => notice.type).sort()).toEqual([
      'feed.posting-paused',
      'feed.removed',
    ]);
    expect((await notices(amara)).map((notice) => notice.type)).toEqual(['feed.report-reviewed']);
    expect((await notices(sarah)).map((notice) => notice.type)).toEqual(['feed.report-reviewed']);

    const again = await call('POST', `/admin/feed/comments/${comment.id}/decision`, token, {
      decision: 'dismiss',
      tellAuthor: false,
      reason: 'Twice',
    });
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('feed.already_decided');

    const actions = (await activity(token)).items.map((entry) => entry.action);
    expect(actions).toEqual(expect.arrayContaining(['Removed comment', 'Paused posting']));
  });

  it('refuses decisions an item can’t get, and dismisses without telling the author', async () => {
    const withPhoto = await post(sarah, 'Wall', { photos: 1 });
    const photo = withPhoto.photos[0]!;
    await report(amara, { photoId: photo.id }, 'Not a study photo');
    const hide = await call('POST', `/admin/feed/photos/${photo.id}/decision`, token, {
      decision: 'hide',
      tellAuthor: true,
      reason: 'Hide it',
    });
    expect(hide.statusCode).toBe(400);
    const dismissed = await call('POST', `/admin/feed/photos/${photo.id}/dismiss`, token, {
      reason: 'It is a study photo.',
    });
    expect(dismissed.statusCode).toBe(200);
    expect(await notices(sarah)).toHaveLength(0);
    expect((await inbox(amara))[0]?.body).toBe(
      'Thanks for telling us. It doesn’t break the feed rules, so it stays up.',
    );
  });
});

describe('Photos', () => {
  it('asks the author for a description once, and removes without a code', async () => {
    const withPhoto = await post(sarah, 'Wall', { photos: 1 });
    const photo = withPhoto.photos[0]!;
    const asked = await call('POST', `/admin/feed/photos/${photo.id}/ask-description`, token, {});
    expect(asked.statusCode).toBe(200);
    expect((await inbox(sarah))[0]?.title).toBe('Add a description to your photo');
    await t.prisma.feedPhoto.update({ where: { id: photo.id }, data: { description: 'Notes' } });
    expect(
      (await call('POST', `/admin/feed/photos/${photo.id}/ask-description`, token, {})).statusCode,
    ).toBe(409);

    const removed = await call('POST', `/admin/feed/photos/${photo.id}/remove`, token, {
      reason: 'Shows a patient’s name.',
    });
    expect(removed.statusCode).toBe(200);
    const [entry] = (await activity(token, '&tab=photos')).items;
    expect(entry).toMatchObject({
      action: 'Removed photo',
      target: 'IMG ward-list-1.jpg',
      confirmedWithCode: false,
    });
  });
});

describe('Posting access', () => {
  it('pauses with a code, moves the end, restores early and lists both tabs', async () => {
    const asked = await call('POST', '/admin/feed/posting-access', token, {
      personId: tobi.id,
      days: 14,
      reason: 'Repeated spam.',
    });
    expect((await confirm(token, asked)).statusCode).toBe(200);
    const paused = data<
      Page<{ id: string; status: string; person: { fullName: string }; by: string }>
    >(await call('GET', '/admin/feed/posting-access', token));
    expect(paused.counts).toEqual({ paused: 1, ended: 0 });
    expect(paused.items[0]).toMatchObject({
      status: 'paused',
      person: { fullName: 'Tobi Okonkwo' },
      by: 'Grace Hopper',
    });
    const pauseId = paused.items[0]!.id;
    const pausedEmail = await sendEmail(tobi, 'feed.posting-paused');
    expect(pausedEmail?.subject).toMatch(/^You can’t post in the feed until /);

    const badDate = await call('POST', `/admin/feed/posting-access/${pauseId}/end-date`, token, {
      until: new Date(Date.now() - DAY).toISOString(),
      reason: 'Oops',
    });
    expect(badDate.statusCode).toBe(400);
    const moved = await call('POST', `/admin/feed/posting-access/${pauseId}/end-date`, token, {
      until: new Date(Date.now() + 3 * DAY).toISOString(),
      reason: 'Agreed to the rules.',
    });
    expect((await confirm(token, moved)).statusCode).toBe(200);

    const restored = await call('POST', `/admin/feed/posting-access/${pauseId}/restore`, token, {
      reason: 'Apologised.',
    });
    expect(restored.statusCode).toBe(200);
    const ended = data<Page<{ status: string; reason: string }>>(
      await call('GET', '/admin/feed/posting-access?tab=ended', token),
    );
    expect(ended.items[0]).toMatchObject({ status: 'restoredEarly', reason: 'Apologised.' });
    expect((await notices(tobi)).map((notice) => notice.type)).toEqual([
      'feed.posting-paused',
      'feed.pause-changed',
      'feed.posting-restored',
    ]);
    const actions = (await activity(token, '&tab=access')).items.map((entry) => entry.action);
    expect(actions).toEqual(['Posting restored', 'Changed pause end', 'Paused posting']);
  });

  it('logs "Pause ended" once when a pause runs to its end', async () => {
    const start = new Date(Date.now() - 4 * DAY);
    await t.prisma.feedPostingPause.create({
      data: {
        userId: amara.id,
        reason: 'Spam',
        startsAt: start,
        until: new Date(start.getTime() + 3 * DAY),
      },
    });
    await call('GET', '/admin/feed/posting-access', token);
    const log = await activity(token, '&tab=access');
    expect(log.items).toHaveLength(1);
    expect(log.items[0]).toMatchObject({
      action: 'Pause ended',
      admin: 'StudiPod',
      detail: 'After 3 days',
    });
    await call('GET', '/admin/feed/posting-access', token);
    expect((await activity(token, '&tab=access')).items).toHaveLength(1);
  });

  it('finds paused candidates by their main exam', async () => {
    const asked = await call('POST', '/admin/feed/posting-access', token, {
      personId: sarah.id,
      days: 3,
      reason: 'Spam',
    });
    await confirm(token, asked);
    expect(
      data<Page<unknown>>(await call('GET', `/admin/feed/posting-access?exam=${FRCA}`, token))
        .total,
    ).toBe(1);
    expect(
      data<{ pauseExams: { id: string }[] }>(await call('GET', '/admin/feed/filters', token))
        .pauseExams,
    ).toEqual([{ id: FRCA, name: 'Final FRCA' }]);
  });
});
