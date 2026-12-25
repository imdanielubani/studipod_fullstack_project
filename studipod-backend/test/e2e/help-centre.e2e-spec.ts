import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { HelpSeedSync } from '../../src/modules/help/help-seed.sync';
import { HELP_SEED_ARTICLES } from '../../src/modules/help/help-seed';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';
import {
  adminWith,
  caller,
  data,
  errorOf,
  removeCustomRoles,
  roleWith,
} from './support/admin-team-helpers';

// The Help centre against the database: what everyone reads (only published articles in
// visible topics, with caching headers), search, topics and articles managed in the admin
// dashboard (drafts, publish, unpublish, reorder, history), permissions, the size limit and
// the audit trail.

jest.setTimeout(180_000);

const SUPER = 'ada.lovelace@studipod.com';
const VIEWER = 'mary.jackson@studipod.com';

interface PublicTopic {
  key: string;
  title: string;
  icon: string;
  articles: { slug: string; title: string; isListed: boolean }[];
}

interface Detail {
  id: string;
  slug: string;
  topicId: string;
  title: string;
  status: 'draft' | 'published' | 'changes';
  publishedVersion: number | null;
  draftUpdatedBy: string | null;
  draft: { title: string; summary: string; body: string; revision: number };
  published: { version: number; body: string; publishedBy: string | null } | null;
}

interface Overview {
  topics: {
    id: string;
    key: string;
    title: string;
    visible: boolean;
    articles: {
      id: string;
      slug: string;
      status: string;
      feedback: {
        helpful: number;
        notHelpful: number;
        total: number;
        helpfulPercent: number | null;
      };
    }[];
  }[];
  icons: string[];
}

let t: TestApp;
let call: ReturnType<typeof caller>;

const publicGet = (path: string, headers: Record<string, string> = {}) =>
  t.app.inject({
    method: 'GET',
    url: `/api/v1${path}`,
    headers: { origin: WEBAPP_ORIGIN, ...headers },
  });

const send = (method: 'PUT' | 'DELETE', path: string, token: string, body?: object) =>
  t.app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { origin: 'http://admin.test', authorization: `Bearer ${token}` },
    ...(body ? { payload: body as Record<string, unknown> } : {}),
  });

async function overview(token: string): Promise<Overview> {
  return data<Overview>(await call('GET', '/admin/help', token));
}

beforeAll(async () => {
  t = await createTestApp();
  call = caller(t);
});

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
  await removeCustomRoles(t);
  await t.prisma.$executeRawUnsafe(
    'TRUNCATE TABLE help_article_versions, help_articles, help_topics CASCADE',
  );
  await t.app.get(HelpSeedSync).sync();
});

describe('public reading', () => {
  it('lists the starting topics and articles, published, with caching headers', async () => {
    const response = await publicGet('/help/topics');
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe(
      'public, max-age=60, stale-while-revalidate=300',
    );
    const topics = data<PublicTopic[]>(response);
    expect(topics.map((topic) => topic.key)).toEqual([
      'getting-started',
      'sessions',
      'video',
      'partners',
      'billing',
      'account',
      'messages',
      'exams',
    ]);
    expect(topics.flatMap((topic) => topic.articles)).toHaveLength(HELP_SEED_ARTICLES.length);
    const billing = topics.find((topic) => topic.key === 'billing')!;
    expect(billing.articles.find((a) => a.slug === 'check-video-minutes')?.isListed).toBe(false);

    const etag = String(response.headers.etag);
    const again = await publicGet('/help/topics', { 'if-none-match': etag });
    expect(again.statusCode).toBe(304);
    expect(again.body).toBe('');
  });

  it('reads an article with its topic, read time and published related articles', async () => {
    const response = await publicGet('/help/articles/cancel-reschedule');
    expect(response.statusCode).toBe(200);
    const article = data<{
      title: string;
      body: string;
      topic: { key: string };
      readMinutes: number;
      related: { slug: string }[];
    }>(response);
    expect(article).toMatchObject({ title: 'Cancel or reschedule', topic: { key: 'sessions' } });
    expect(article.body).toContain('## From Sessions');
    expect(article.readMinutes).toBeGreaterThanOrEqual(1);
    expect(article.related.map((r) => r.slug)).toEqual([
      'late-cancellation',
      'custom-length',
      'video-pause',
    ]);
    expect((await publicGet('/help/articles/nope')).statusCode).toBe(404);
  });

  it('searches published articles, titles first, and checks the query', async () => {
    const found = data<{ items: { slug: string }[]; total: number }>(
      await publicGet('/help/search?q=cancel'),
    );
    expect(found.items[0]?.slug).toBe('cancel-reschedule');
    expect(found.total).toBeGreaterThanOrEqual(2);
    const limited = data<{ items: unknown[] }>(await publicGet('/help/search?q=the&limit=2'));
    expect(limited.items).toHaveLength(2);
    expect((await publicGet('/help/search?q=a')).statusCode).toBe(400);
    expect(data<{ total: number }>(await publicGet('/help/search?q=zebra')).total).toBe(0);
  });

  it('never shows drafts, unpublished articles or hidden topics', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const tree = await overview(admin.token);
    const sessions = tree.topics.find((topic) => topic.key === 'sessions')!;
    const created = data<Detail>(
      await call('POST', '/admin/help/articles', admin.token, {
        topicId: sessions.id,
        title: 'Secret plans',
        summary: 'Hidden for now…',
        body: 'A **secret** draft.',
      }),
    );
    expect(created).toMatchObject({ status: 'draft', slug: 'secret-plans' });
    expect((await publicGet('/help/articles/secret-plans')).statusCode).toBe(404);
    expect(data<{ total: number }>(await publicGet('/help/search?q=secret')).total).toBe(0);

    await call('PATCH', `/admin/help/topics/${sessions.id}`, admin.token, { visible: false });
    const topics = data<PublicTopic[]>(await publicGet('/help/topics'));
    expect(topics.map((topic) => topic.key)).not.toContain('sessions');
    expect((await publicGet('/help/articles/cancel-reschedule')).statusCode).toBe(404);
  });
});

describe('editing and publishing', () => {
  it('saves drafts, publishes, unpublishes and keeps the history', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const tree = await overview(admin.token);
    const id = tree.topics
      .flatMap((topic) => topic.articles)
      .find((a) => a.slug === 'cancel-reschedule')!.id;
    const before = data<Detail>(await call('GET', `/admin/help/articles/${id}`, admin.token));
    expect(before).toMatchObject({ status: 'published', publishedVersion: 1 });

    const saved = await send('PUT', `/admin/help/articles/${id}/draft`, admin.token, {
      title: 'Cancel or reschedule',
      summary: 'Change a booked session from Sessions…',
      body: '## New\n\nA **changed** text.',
      revision: before.draft.revision,
    });
    expect(saved.statusCode).toBe(200);
    expect(data<Detail>(saved)).toMatchObject({
      status: 'changes',
      draftUpdatedBy: 'Ada Lovelace',
    });
    const live = data<{ body: string }>(await publicGet('/help/articles/cancel-reschedule'));
    expect(live.body).not.toContain('changed');

    const stale = await send('PUT', `/admin/help/articles/${id}/draft`, admin.token, {
      title: 'x',
      summary: 'y',
      body: 'z',
      revision: before.draft.revision,
    });
    expect(errorOf(stale).code).toBe('help.draft_changed');

    const published = await call('POST', `/admin/help/articles/${id}/publish`, admin.token, {
      revision: data<Detail>(saved).draft.revision,
    });
    expect(published.statusCode).toBe(200);
    expect(data<Detail>(published)).toMatchObject({
      status: 'published',
      publishedVersion: 2,
      published: { version: 2, publishedBy: 'Ada Lovelace' },
    });
    expect(
      data<{ body: string }>(await publicGet('/help/articles/cancel-reschedule')).body,
    ).toContain('changed');
    const again = await call('POST', `/admin/help/articles/${id}/publish`, admin.token, {});
    expect(errorOf(again).code).toBe('help.nothing_to_publish');

    const versions = data<{ items: { version: number; isCurrent: boolean }[]; total: number }>(
      await call('GET', `/admin/help/articles/${id}/versions`, admin.token),
    );
    expect(versions.total).toBe(2);
    expect(versions.items[0]).toMatchObject({ version: 2, isCurrent: true });
    const restored = data<Detail>(
      await call('POST', `/admin/help/articles/${id}/versions/1/restore`, admin.token, {}),
    );
    expect(restored.status).toBe('changes');
    expect(restored.draft.body).toContain('## From Sessions');

    const unpublished = await call('POST', `/admin/help/articles/${id}/unpublish`, admin.token);
    expect(data<Detail>(unpublished)).toMatchObject({ status: 'draft', publishedVersion: null });
    expect((await publicGet('/help/articles/cancel-reschedule')).statusCode).toBe(404);
    const twice = await call('POST', `/admin/help/articles/${id}/unpublish`, admin.token);
    expect(errorOf(twice).code).toBe('help.not_published');
  });

  it('adds, moves, links, reorders and deletes topics and articles', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const topic = await call('POST', '/admin/help/topics', admin.token, {
      title: 'Study groups',
      description: 'Joining and leaving groups.',
      icon: 'groups',
    });
    expect(topic.statusCode).toBe(201);
    const topicId = data<{ id: string; key: string }>(topic).id;
    expect(data<{ key: string }>(topic).key).toBe('study-groups');
    const badIcon = await call('POST', '/admin/help/topics', admin.token, {
      title: 'Bad',
      icon: 'rocket',
    });
    expect(badIcon.statusCode).toBe(400);

    const first = data<Detail>(
      await call('POST', '/admin/help/articles', admin.token, {
        topicId,
        title: 'Leave a group',
        summary: 'From the group menu…',
        body: 'Choose **Leave**.',
      }),
    );
    const second = data<Detail>(
      await call('POST', '/admin/help/articles', admin.token, {
        topicId,
        title: 'Leave a group',
        summary: 'Another one…',
        body: 'Text.',
      }),
    );
    expect(second.slug).toBe('leave-a-group-2');
    const taken = await call('POST', '/admin/help/articles', admin.token, {
      topicId,
      title: 'Dup',
      slug: 'leave-a-group',
    });
    expect(errorOf(taken).code).toBe('help.slug_taken');

    const linked = await call('PATCH', `/admin/help/articles/${first.id}`, admin.token, {
      related: [second.slug, 'cancel-reschedule'],
    });
    expect(linked.statusCode).toBe(200);
    const unknown = await call('PATCH', `/admin/help/articles/${first.id}`, admin.token, {
      related: ['no-such-article'],
    });
    expect(errorOf(unknown).code).toBe('help.unknown_related');

    const order = await send('PUT', `/admin/help/topics/${topicId}/articles/order`, admin.token, {
      ids: [second.id, first.id],
    });
    expect(data<{ id: string }[]>(order).map((a) => a.id)).toEqual([second.id, first.id]);
    const mismatch = await send(
      'PUT',
      `/admin/help/topics/${topicId}/articles/order`,
      admin.token,
      {
        ids: [first.id],
      },
    );
    expect(errorOf(mismatch).code).toBe('help.order_mismatch');

    const tree = await overview(admin.token);
    const ids = tree.topics.map((item) => item.id);
    const reversed = await send('PUT', '/admin/help/topics/order', admin.token, {
      ids: [...ids].reverse(),
    });
    expect(data<Overview>(reversed).topics[0]?.key).toBe('study-groups');

    const notEmpty = await send('DELETE', `/admin/help/topics/${topicId}`, admin.token);
    expect(errorOf(notEmpty).code).toBe('help.topic_not_empty');
    // Renaming an article updates the links to it.
    await call('PATCH', `/admin/help/articles/${second.id}`, admin.token, { slug: 'leaving' });
    const relinked = data<{ related: string[] }>(
      await call('GET', `/admin/help/articles/${first.id}`, admin.token),
    );
    expect(relinked.related).toEqual(['leaving', 'cancel-reschedule']);
    expect((await send('DELETE', `/admin/help/articles/${first.id}`, admin.token)).statusCode).toBe(
      204,
    );
    expect(
      (await send('DELETE', `/admin/help/articles/${second.id}`, admin.token)).statusCode,
    ).toBe(204);
    expect((await send('DELETE', `/admin/help/topics/${topicId}`, admin.token)).statusCode).toBe(
      204,
    );
    expect((await call('GET', `/admin/help/articles/${first.id}`, admin.token)).statusCode).toBe(
      404,
    );
    expect((await call('GET', '/admin/help/articles/not-a-uuid', admin.token)).statusCode).toBe(
      404,
    );
  });
});

describe('permissions', () => {
  it('needs help.view to read and help.manage to change', async () => {
    await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'help-readers', ['help.view'], 'Help readers');
    const viewer = await adminWith(t, VIEWER, 'Mary', 'Jackson', ['help-readers']);
    const tree = await overview(viewer.token);
    const id = tree.topics[0]!.articles[0]!.id;
    expect((await call('GET', `/admin/help/articles/${id}`, viewer.token)).statusCode).toBe(200);
    const save = await send('PUT', `/admin/help/articles/${id}/draft`, viewer.token, {
      title: 'x',
      summary: 'y',
      body: 'z',
    });
    expect(save.statusCode).toBe(403);
    expect(
      (await call('POST', `/admin/help/articles/${id}/publish`, viewer.token, {})).statusCode,
    ).toBe(403);
    expect(
      (await call('POST', '/admin/help/topics', viewer.token, { title: 'x', icon: 'help' }))
        .statusCode,
    ).toBe(403);
    expect((await call('GET', '/admin/help')).statusCode).toBe(401);

    await roleWith(t, 'nobody', ['dashboard.view'], 'Nobody');
    const other = await adminWith(t, 'dorothy.vaughan@studipod.com', 'Dorothy', 'Vaughan', [
      'nobody',
    ]);
    expect((await call('GET', '/admin/help', other.token)).statusCode).toBe(403);
  });

  it('gives Super Admin the help permissions and groups them under Support', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const catalogue = data<{ groups: { key: string; permissions: { key: string }[] }[] }>(
      await call('GET', '/admin/roles/catalogue', admin.token),
    );
    const support = catalogue.groups.find((g) => g.key === 'support');
    expect(support?.permissions.map((p) => p.key)).toEqual(
      expect.arrayContaining(['help.view', 'help.manage']),
    );
    expect(catalogue.groups.flatMap((g) => g.permissions.map((p) => p.key))).not.toContain(
      'helpcentre.manage',
    );
  });
});

describe('validation and audit', () => {
  it('refuses bodies over 100 KB and empty titles', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const id = (await overview(admin.token)).topics[0]!.articles[0]!.id;
    const big = await send('PUT', `/admin/help/articles/${id}/draft`, admin.token, {
      title: 'Big',
      summary: 'Big…',
      body: 'é'.repeat(60 * 1024),
    });
    expect(big.statusCode).toBe(413);
    expect(errorOf(big)).toMatchObject({ code: 'help.too_large', meta: { maxBytes: 100 * 1024 } });
    const empty = await send('PUT', `/admin/help/articles/${id}/draft`, admin.token, {
      title: '',
      summary: 'x',
      body: 'x',
    });
    expect(empty.statusCode).toBe(400);
  });

  it('audits changes with readable lines in the Support area', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const id = (await overview(admin.token)).topics[0]!.articles[0]!.id;
    const current = data<Detail>(await call('GET', `/admin/help/articles/${id}`, admin.token));
    await send('PUT', `/admin/help/articles/${id}/draft`, admin.token, {
      title: 'Set up your profile',
      summary: current.draft.summary,
      body: 'New text.',
    });
    await call('POST', `/admin/help/articles/${id}/publish`, admin.token, {});
    await call('POST', `/admin/help/articles/${id}/unpublish`, admin.token);
    const actions = (
      await t.prisma.auditLog.findMany({
        where: { action: { startsWith: 'admin.help.' } },
        orderBy: { createdAt: 'asc' },
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'admin.help.draft_saved',
      'admin.help.published',
      'admin.help.unpublished',
    ]);
    const published = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.help.published' },
    });
    expect(published.metadata).toMatchObject({ helpArticleId: id, version: 2 });

    const log = data<{ items: { summary: string }[] }>(
      await call('GET', '/admin/audit-logs?area=support', admin.token),
    );
    expect(log.items.map((item) => item.summary)).toContain(
      'Published the help article Set up your profile (version 2)',
    );
  });
});

describe('was this helpful?', () => {
  const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

  async function candidateToken(firstName: string, lastName: string): Promise<string> {
    const user = await t.prisma.user.create({
      data: {
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
        firstName,
        lastName,
        emailVerifiedAt: new Date(),
      },
    });
    const sessions = t.app.get(CandidateSessionService);
    return (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  }

  const answer = (token: string | null, slug: string, body?: object) =>
    t.app.inject({
      method: body ? 'POST' : 'GET',
      url: `/api/v1/help/articles/${slug}/feedback`,
      headers: {
        origin: WEBAPP_ORIGIN,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { payload: body as Record<string, unknown> } : {}),
    });

  interface Mine {
    helpful: boolean | null;
    comment: string | null;
    answeredAt: string | null;
  }

  it('needs a signed-in candidate and a published article', async () => {
    expect((await answer(null, 'cancel-reschedule', { helpful: true })).statusCode).toBe(401);
    expect((await answer(null, 'cancel-reschedule')).statusCode).toBe(401);
    const token = await candidateToken('Grace', 'Hopper');
    expect((await answer(token, 'nope', { helpful: true })).statusCode).toBe(404);
    expect((await answer(token, 'cancel-reschedule', { helpful: 'yes' })).statusCode).toBe(400);
    const long = await answer(token, 'cancel-reschedule', {
      helpful: false,
      comment: 'x'.repeat(501),
    });
    expect(long.statusCode).toBe(400);
  });

  it('keeps one answer per candidate, which they can change, and a comment only with a no', async () => {
    const token = await candidateToken('Grace', 'Hopper');
    expect(data<Mine>(await answer(token, 'cancel-reschedule'))).toEqual({
      helpful: null,
      comment: null,
      answeredAt: null,
    });
    const yes = await answer(token, 'cancel-reschedule', { helpful: true, comment: 'Ignored' });
    expect(yes.statusCode).toBe(200);
    expect(data<Mine>(yes)).toMatchObject({ helpful: true, comment: null });

    const no = await answer(token, 'cancel-reschedule', {
      helpful: false,
      comment: '  It doesn’t say what happens to my booking.  ',
    });
    expect(data<Mine>(no)).toMatchObject({
      helpful: false,
      comment: 'It doesn’t say what happens to my booking.',
    });
    expect(data<Mine>(await answer(token, 'cancel-reschedule'))).toMatchObject({ helpful: false });
    expect(await t.prisma.helpArticleFeedback.count()).toBe(1);
  });

  it('shows counts in the Help centre and comments with full names on the article', async () => {
    const grace = await candidateToken('Grace', 'Hopper');
    const alan = await candidateToken('Alan', 'Turing');
    const edsger = await candidateToken('Edsger', 'Dijkstra');
    await answer(grace, 'cancel-reschedule', { helpful: true });
    await answer(alan, 'cancel-reschedule', { helpful: true });
    await answer(edsger, 'cancel-reschedule', { helpful: false, comment: 'Too short.' });

    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const articles = (await overview(admin.token)).topics.flatMap((topic) => topic.articles);
    const article = articles.find((a) => a.slug === 'cancel-reschedule')!;
    expect(article.feedback).toEqual({ helpful: 2, notHelpful: 1, total: 3, helpfulPercent: 67 });
    expect(articles.find((a) => a.slug !== 'cancel-reschedule')!.feedback).toEqual({
      helpful: 0,
      notHelpful: 0,
      total: 0,
      helpfulPercent: null,
    });

    const detail = await call('GET', `/admin/help/articles/${article.id}/feedback`, admin.token);
    expect(detail.statusCode).toBe(200);
    expect(data(detail)).toMatchObject({
      helpful: 2,
      notHelpful: 1,
      helpfulPercent: 67,
      comments: {
        items: [{ comment: 'Too short.', author: 'Edsger Dijkstra' }],
        total: 1,
        page: 1,
        pageSize: 10,
      },
    });
    const missing = await call(
      'GET',
      '/admin/help/articles/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e/feedback',
      admin.token,
    );
    expect(missing.statusCode).toBe(404);
  });
});
