import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';
const HOUR = 3_600_000;
const UNKNOWN = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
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
    error: {
      code: string;
      meta?: Record<string, unknown>;
      details?: { field: string; issue: string }[];
    };
  }>().error;

interface Person {
  id: string;
  token: string;
}

interface Collection {
  id: string;
  ownerId: string;
  title: string;
  isMine: boolean;
  postCount: number;
  postIds: string[];
  cover: { kind: string; url: string | null; posterUrl: string | null } | null;
}

interface CollectionPage {
  collection: Collection;
  items: { id: string; status: string }[];
  nextCursor: string | null;
}

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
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
  return { id: user.id, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

/** A post by `author`, posted `hoursAgo`, with one photo unless `photo` is false. */
async function post(
  author: Person,
  options: {
    audience?: 'EVERYONE' | 'PARTNERS';
    status?: 'LIVE' | 'HIDDEN' | 'REMOVED';
    hoursAgo?: number;
    photo?: boolean;
  } = {},
): Promise<string> {
  const at = new Date(Date.now() - (options.hoursAgo ?? 1) * HOUR);
  const status = options.status ?? 'LIVE';
  const created = await t.prisma.feedPost.create({
    data: {
      kind: 'POST',
      authorId: author.id,
      text: 'My one-page summary of ultrasound physics.',
      audience: options.audience ?? 'EVERYONE',
      status,
      createdAt: at,
      publishedAt: at,
      ...(options.photo === false
        ? {}
        : {
            photos: {
              create: {
                position: 1,
                fileKey: `feed/${author.id}/${Math.random().toString(36).slice(2)}.jpg`,
                fileName: 'notes.jpg',
                sizeBytes: 1000,
                contentType: 'image/jpeg',
              },
            },
          }),
    },
  });
  return created.id;
}

const create = (person: Person, title: string, postIds: string[]) =>
  call('POST', '/feed/collections', person.token, { title, postIds });

async function created(person: Person, title: string, postIds: string[]): Promise<Collection> {
  const response = await create(person, title, postIds);
  expect(response.statusCode).toBe(201);
  return data<Collection>(response);
}

const listOf = async (viewer: Person, owner: Person) => {
  const response = await call('GET', `/feed/people/${owner.id}/collections`, viewer.token);
  expect(response.statusCode).toBe(200);
  return data<{ items: Collection[] }>(response).items;
};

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

describe('Feed collections', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/feed/collections')).statusCode).toBe(401);
    expect((await call('POST', '/feed/collections', undefined, {})).statusCode).toBe(401);
  });

  it('makes a collection of the candidate’s own posts, in the order picked', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const words = await post(amara, { photo: false });
    const old = await post(amara, { hoursAgo: 72 });
    const collection = await created(amara, '  Physics   notes ', [old, words]);
    expect(collection).toMatchObject({
      title: 'Physics notes',
      isMine: true,
      ownerId: amara.id,
      postCount: 2,
      postIds: [old, words],
    });
    // The cover is the first post's first photo, even when it left the feed days ago.
    expect(collection.cover).toMatchObject({ kind: 'photo', posterUrl: null });
    expect(collection.cover?.url).toContain(`/feed/${amara.id}/`);

    const mine = data<{ items: Collection[] }>(
      await call('GET', '/feed/collections', amara.token),
    ).items;
    expect(mine.map((item) => item.id)).toEqual([collection.id]);
    expect(await listOf(amara, amara)).toEqual(mine);

    // Words-only first post: no cover.
    const flipped = await created(amara, 'Words first', [words, old]);
    expect(flipped.cover).toBeNull();
  });

  it('checks the title and the posts', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const own = await post(amara);
    const removed = await post(amara, { status: 'REMOVED' });
    const theirs = await post(kwame);

    const empty = await create(amara, '   ', [own]);
    expect(empty.statusCode).toBe(400);
    expect(errorOf(empty).details?.[0]?.field).toBe('title');
    const long = await create(amara, 'x'.repeat(41), [own]);
    expect(long.statusCode).toBe(400);
    expect(errorOf(long).details?.[0]?.field).toBe('title');

    for (const ids of [[own, theirs], [removed], [UNKNOWN]]) {
      const response = await create(amara, 'Notes', ids);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).details?.[0]).toMatchObject({
        field: 'postIds',
        issue: 'isOwnPost',
      });
    }

    await created(amara, 'Notes', [own]);
    const again = await create(amara, 'NOTES', []);
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('feed.collection_name_taken');
    // Another person may use the same name.
    await created(kwame, 'Notes', [theirs]);
  });

  it('allows up to 20 collections', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    await t.prisma.feedCollection.createMany({
      data: Array.from({ length: 20 }, (_, index) => ({
        ownerId: amara.id,
        title: `Set ${index + 1}`,
      })),
    });
    const response = await create(amara, 'One more', []);
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toMatchObject({
      code: 'feed.collection_limit_reached',
      meta: { max: 20 },
    });
  });

  it('shows each viewer only the posts they may see on the profile', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const chidi = await candidate('Chidi', 'Okafor');
    await partners(amara, chidi);
    const open = await post(amara);
    const forPartners = await post(amara, { audience: 'PARTNERS' });
    const hidden = await post(amara, { status: 'HIDDEN' });
    const mixed = await created(amara, 'Mixed', [forPartners, open, hidden]);
    const partnersOnly = await created(amara, 'Partners only', [forPartners]);
    const empty = await created(amara, 'Empty', []);

    expect((await listOf(amara, amara)).map((item) => [item.title, item.postCount])).toEqual([
      ['Mixed', 3],
      ['Partners only', 1],
      ['Empty', 0],
    ]);
    expect((await listOf(chidi, amara)).map((item) => [item.title, item.postIds])).toEqual([
      ['Mixed', [forPartners, open]],
      ['Partners only', [forPartners]],
    ]);
    const forKwame = await listOf(kwame, amara);
    expect(forKwame.map((item) => [item.title, item.postIds, item.isMine])).toEqual([
      ['Mixed', [open], false],
    ]);

    const page = data<CollectionPage>(
      await call('GET', `/feed/collections/${mixed.id}`, kwame.token),
    );
    expect(page.items.map((item) => item.id)).toEqual([open]);
    expect(page.nextCursor).toBeNull();
    const ownPage = data<CollectionPage>(
      await call('GET', `/feed/collections/${mixed.id}`, amara.token),
    );
    expect(ownPage.items.map((item) => [item.id, item.status])).toEqual([
      [forPartners, 'live'],
      [open, 'live'],
      [hidden, 'hidden'],
    ]);

    for (const id of [partnersOnly.id, empty.id, UNKNOWN]) {
      const response = await call('GET', `/feed/collections/${id}`, kwame.token);
      expect(response.statusCode).toBe(404);
      expect(errorOf(response).code).toBe('feed.not_found');
    }

    // A post removed by an administrator leaves the collection for everyone.
    await t.prisma.feedPost.update({ where: { id: open }, data: { status: 'REMOVED' } });
    expect(await listOf(kwame, amara)).toEqual([]);
    expect((await listOf(amara, amara))[0]?.postIds).toEqual([forPartners, hidden]);
  });

  it('is "not found" across a block, either way', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const collection = await created(amara, 'Notes', [await post(amara)]);
    await t.prisma.userBlock.create({
      data: { blockerId: kwame.id, blockedId: amara.id, source: 'PROFILE' },
    });
    for (const [viewer, path] of [
      [kwame, `/feed/people/${amara.id}/collections`],
      [kwame, `/feed/collections/${collection.id}`],
      [amara, `/feed/people/${kwame.id}/collections`],
    ] as const) {
      const response = await call('GET', path, viewer.token);
      expect(response.statusCode).toBe(404);
      expect(errorOf(response).code).toBe('feed.not_found');
    }
    // The owner still has theirs.
    expect((await call('GET', `/feed/collections/${collection.id}`, amara.token)).statusCode).toBe(
      200,
    );
  });

  it('pages a long collection in the owner’s order', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const ids: string[] = [];
    for (let index = 0; index < 35; index += 1) ids.push(await post(amara, { photo: false }));
    const collection = await created(amara, 'Everything', ids);
    const first = data<CollectionPage>(
      await call('GET', `/feed/collections/${collection.id}`, amara.token),
    );
    expect(first.items.map((item) => item.id)).toEqual(ids.slice(0, 30));
    expect(first.nextCursor).not.toBeNull();
    const second = data<CollectionPage>(
      await call(
        'GET',
        `/feed/collections/${collection.id}?cursor=${first.nextCursor}`,
        amara.token,
      ),
    );
    expect(second.items.map((item) => item.id)).toEqual(ids.slice(30));
    expect(second.nextCursor).toBeNull();
    const bad = await call('GET', `/feed/collections/${collection.id}?cursor=bm9wZQ`, amara.token);
    expect(bad.statusCode).toBe(400);
  });

  it('renames, reorders and deletes only the owner’s collections', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const [one, two, three] = [await post(amara), await post(amara), await post(amara)];
    const notes = await created(amara, 'Notes', [one, two]);
    await created(amara, 'Wins', []);

    const taken = await call('PATCH', `/feed/collections/${notes.id}`, amara.token, {
      title: 'wins',
    });
    expect(taken.statusCode).toBe(409);
    expect(errorOf(taken).code).toBe('feed.collection_name_taken');

    // Changing only the case of its own name is fine.
    const recased = await call('PATCH', `/feed/collections/${notes.id}`, amara.token, {
      title: 'NOTES',
    });
    expect(recased.statusCode).toBe(200);
    expect(data<Collection>(recased).title).toBe('NOTES');

    const changed = await call('PATCH', `/feed/collections/${notes.id}`, amara.token, {
      title: 'Physics',
      postIds: [three, one],
    });
    expect(changed.statusCode).toBe(200);
    expect(data<Collection>(changed)).toMatchObject({ title: 'Physics', postIds: [three, one] });

    // Renaming alone keeps the posts.
    const renamed = data<Collection>(
      await call('PATCH', `/feed/collections/${notes.id}`, amara.token, { title: 'Physics 2' }),
    );
    expect(renamed.postIds).toEqual([three, one]);

    for (const response of [
      await call('PATCH', `/feed/collections/${notes.id}`, kwame.token, { title: 'Mine' }),
      await call('DELETE', `/feed/collections/${notes.id}`, kwame.token),
    ]) {
      expect(response.statusCode).toBe(404);
    }

    // Deleting a post takes it out of the collection.
    await call('DELETE', `/feed/posts/${three}`, amara.token);
    expect(
      data<CollectionPage>(await call('GET', `/feed/collections/${notes.id}`, amara.token))
        .collection.postIds,
    ).toEqual([one]);

    expect((await call('DELETE', `/feed/collections/${notes.id}`, amara.token)).statusCode).toBe(
      204,
    );
    expect((await call('GET', `/feed/collections/${notes.id}`, amara.token)).statusCode).toBe(404);
    // The posts stay.
    expect((await call('GET', `/feed/posts/${one}`, amara.token)).statusCode).toBe(200);
  });

  it('lets candidates report someone else’s collection, once, for a reason that fits a title', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const collection = await created(amara, 'Paper 2 answers', [await post(amara)]);
    const report = (person: Person, body: object) =>
      call('POST', '/feed/reports', person.token, {
        type: 'collection',
        id: collection.id,
        ...body,
      });

    const first = await report(kwame, { reason: 'liveExam', note: '  Live paper. ' });
    expect(first.statusCode).toBe(204);
    // Reporting again keeps the first report.
    expect((await report(kwame, { reason: 'spam' })).statusCode).toBe(204);
    const rows = await t.prisma.feedReport.findMany({ where: { collectionId: collection.id } });
    expect(rows).toEqual([
      expect.objectContaining({
        targetType: 'COLLECTION',
        reporterId: kwame.id,
        reason: 'Sharing questions from a live exam',
        note: 'Live paper.',
        resolvedAt: null,
      }),
    ]);

    const wrongReason = await report(kwame, { reason: 'falseInfo' });
    expect(wrongReason.statusCode).toBe(400);
    expect(errorOf(wrongReason).details?.[0]?.field).toBe('reason');

    const own = await report(amara, { reason: 'spam' });
    expect(own.statusCode).toBe(403);
    expect(errorOf(own).code).toBe('feed.not_allowed');

    const unknown = await call('POST', '/feed/reports', kwame.token, {
      type: 'collection',
      id: UNKNOWN,
      reason: 'spam',
    });
    expect(unknown.statusCode).toBe(404);
  });

  it('can’t report a collection across a block or with nothing the reporter may see', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const chidi = await candidate('Chidi', 'Okafor');
    const open = await created(amara, 'Notes', [await post(amara)]);
    const partnersOnly = await created(amara, 'Partners', [
      await post(amara, { audience: 'PARTNERS' }),
    ]);
    await t.prisma.userBlock.create({
      data: { blockerId: amara.id, blockedId: chidi.id, source: 'PROFILE' },
    });
    for (const [person, id] of [
      [chidi, open.id],
      [kwame, partnersOnly.id],
    ] as const) {
      const response = await call('POST', '/feed/reports', person.token, {
        type: 'collection',
        id,
        reason: 'spam',
      });
      expect(response.statusCode).toBe(404);
      expect(errorOf(response).code).toBe('feed.not_found');
    }
  });

  it('hides a removed collection from everyone, its owner too, and frees its name', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const kwame = await candidate('Kwame', 'Mensah');
    const removed = await created(amara, 'Notes', [await post(amara)]);
    const kept = await created(amara, 'Wins', [await post(amara)]);
    await t.prisma.feedCollection.update({
      where: { id: removed.id },
      data: { status: 'REMOVED' },
    });

    expect((await listOf(amara, amara)).map((item) => item.id)).toEqual([kept.id]);
    expect((await listOf(kwame, amara)).map((item) => item.id)).toEqual([kept.id]);
    expect(
      data<{ items: Collection[] }>(await call('GET', '/feed/collections', amara.token)).items.map(
        (item) => item.id,
      ),
    ).toEqual([kept.id]);
    for (const response of [
      await call('GET', `/feed/collections/${removed.id}`, amara.token),
      await call('GET', `/feed/collections/${removed.id}`, kwame.token),
      await call('PATCH', `/feed/collections/${removed.id}`, amara.token, { title: 'Back' }),
      await call('DELETE', `/feed/collections/${removed.id}`, amara.token),
      await call('POST', '/feed/reports', kwame.token, {
        type: 'collection',
        id: removed.id,
        reason: 'spam',
      }),
    ]) {
      expect(response.statusCode).toBe(404);
      expect(errorOf(response).code).toBe('feed.not_found');
    }

    // A removed collection doesn't hold its name or count towards the 20.
    const again = await created(amara, 'notes', []);
    expect(again.title).toBe('notes');
  });
});
