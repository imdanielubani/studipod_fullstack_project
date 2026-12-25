import type { LightMyRequestResponse } from 'fastify';
import { LegalSeedSync } from '../../src/modules/legal/legal-seed.sync';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';
import {
  actionCode,
  adminWith,
  caller,
  data,
  errorOf,
  removeCustomRoles,
  roleWith,
} from './support/admin-team-helpers';

// Legal documents against the database: what everyone reads (only published versions, with
// caching headers), drafts, publishing with an emailed code, the version history, restoring,
// permissions, size limits and the audit trail.

jest.setTimeout(180_000);

const SUPER = 'ada.lovelace@studipod.com';
const VIEWER = 'mary.jackson@studipod.com';

interface Detail {
  key: string;
  title: string;
  status: 'published' | 'draft';
  publishedVersion: number | null;
  draftUpdatedBy: string | null;
  draft: { title: string; body: string; revision: number; restoredFrom: number | null };
  published: { version: number; body: string; publishedBy: string | null } | null;
  canNotifyUsers: boolean;
}

let t: TestApp;
let call: ReturnType<typeof caller>;

const publicGet = (path: string, headers: Record<string, string> = {}) =>
  t.app.inject({
    method: 'GET',
    url: `/api/v1${path}`,
    headers: { origin: WEBAPP_ORIGIN, ...headers },
  });

const put = (path: string, token: string, body: object) =>
  t.app.inject({
    method: 'PUT',
    url: `/api/v1${path}`,
    headers: { origin: 'http://admin.test', authorization: `Bearer ${token}` },
    payload: body as Record<string, unknown>,
  });

async function publish(
  token: string,
  key: string,
  body: { revision: number; note?: string; notifyUsers?: boolean },
): Promise<LightMyRequestResponse> {
  const started = await call('POST', `/admin/legal/${key}/publish`, token, body);
  if (started.statusCode !== 200) return started;
  const { challengeId } = data<{ challengeId: string }>(started);
  return call('POST', `/admin/legal/challenges/${challengeId}/confirm`, token, {
    code: actionCode(t, SUPER),
  });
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
    'TRUNCATE TABLE legal_challenges, legal_document_versions, legal_documents, announcements CASCADE',
  );
  await t.app.get(LegalSeedSync).sync();
});

describe('public reading', () => {
  it('lists the five documents in order, seeded as version 1, with caching headers', async () => {
    const response = await publicGet('/legal');
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe(
      'public, max-age=60, stale-while-revalidate=300',
    );
    const list = data<{ key: string; version: number; title: string }[]>(response);
    expect(list.map((item) => item.key)).toEqual([
      'terms',
      'privacy',
      'cookies',
      'community',
      'acceptable-use',
    ]);
    expect(list.every((item) => item.version === 1)).toBe(true);

    const privacy = await publicGet('/legal/privacy');
    expect(data<{ body: string }>(privacy).body).toContain('## The short version');
    const etag = String(privacy.headers.etag);
    const again = await publicGet('/legal/privacy', { 'if-none-match': etag });
    expect(again.statusCode).toBe(304);
    expect(again.body).toBe('');
    expect((await publicGet('/legal/nope')).statusCode).toBe(404);
  });

  it('never shows a draft, and shows the new version once published', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const before = data<Detail>(await call('GET', '/admin/legal/terms', admin.token));
    const etag = String((await publicGet('/legal/terms')).headers.etag);

    const saved = await put('/admin/legal/terms/draft', admin.token, {
      title: 'Terms of service',
      body: '## 1. Who we are\n\nA **secret** draft.',
      revision: before.draft.revision,
    });
    expect(saved.statusCode).toBe(200);
    expect(data<Detail>(saved)).toMatchObject({ status: 'draft', draftUpdatedBy: 'Ada Lovelace' });
    expect(data<{ body: string }>(await publicGet('/legal/terms')).body).not.toContain('secret');

    const published = await publish(admin.token, 'terms', {
      revision: data<Detail>(saved).draft.revision,
      note: 'First real text.',
    });
    expect(published.statusCode).toBe(200);
    expect(data<Detail>(published)).toMatchObject({
      status: 'published',
      publishedVersion: 2,
      published: { version: 2, publishedBy: 'Ada Lovelace' },
    });
    const now = await publicGet('/legal/terms', { 'if-none-match': etag });
    expect(now.statusCode).toBe(200);
    expect(data<{ version: number; body: string }>(now)).toMatchObject({ version: 2 });
    expect(data<{ body: string }>(now).body).toContain('secret');
  });
});

describe('permissions', () => {
  it('needs legal.view to read and legal.manage to change', async () => {
    await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'legal-readers', ['legal.view'], 'Legal readers');
    const viewer = await adminWith(t, VIEWER, 'Mary', 'Jackson', ['legal-readers']);
    expect((await call('GET', '/admin/legal', viewer.token)).statusCode).toBe(200);
    expect((await call('GET', '/admin/legal/terms/versions', viewer.token)).statusCode).toBe(200);
    const save = await put('/admin/legal/terms/draft', viewer.token, { title: 'x', body: 'y' });
    expect(save.statusCode).toBe(403);
    const start = await call('POST', '/admin/legal/terms/publish', viewer.token, { revision: 1 });
    expect(start.statusCode).toBe(403);
    const restore = await call('POST', '/admin/legal/terms/versions/1/restore', viewer.token, {});
    expect(restore.statusCode).toBe(403);
    expect((await call('GET', '/admin/legal')).statusCode).toBe(401);

    await roleWith(t, 'nobody', ['dashboard.view'], 'Nobody');
    const other = await adminWith(t, 'dorothy.vaughan@studipod.com', 'Dorothy', 'Vaughan', [
      'nobody',
    ]);
    expect((await call('GET', '/admin/legal', other.token)).statusCode).toBe(403);
  });

  it('gives Super Admin the new permissions and groups them under Admin & Security', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const catalogue = data<{
      groups: { key: string; permissions: { key: string; sensitive: boolean }[] }[];
    }>(await call('GET', '/admin/roles/catalogue', admin.token));
    const group = catalogue.groups.find((g) => g.key === 'admin-security');
    expect(group?.permissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'legal.view', sensitive: false }),
        expect.objectContaining({ key: 'legal.manage', sensitive: true }),
      ]),
    );
  });
});

describe('publishing', () => {
  it('needs the emailed code, refuses a wrong one and a draft that changed meanwhile', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const nothing = await call('POST', '/admin/legal/terms/publish', admin.token, { revision: 1 });
    expect(errorOf(nothing).code).toBe('legal.nothing_to_publish');

    const saved = data<Detail>(
      await put('/admin/legal/terms/draft', admin.token, { title: 'Terms', body: 'New text' }),
    );
    const started = await call('POST', '/admin/legal/terms/publish', admin.token, {
      revision: saved.draft.revision,
    });
    expect(started.statusCode).toBe(200);
    const { challengeId } = data<{ challengeId: string }>(started);
    const wrong = await call(
      'POST',
      `/admin/legal/challenges/${challengeId}/confirm`,
      admin.token,
      {
        code: actionCode(t, SUPER) === '000000' ? '111111' : '000000',
      },
    );
    expect(errorOf(wrong).code).toBe('CODE_INCORRECT');
    expect(
      data<Detail>(await call('GET', '/admin/legal/terms', admin.token)).publishedVersion,
    ).toBe(1);

    // Someone saves again before the code is entered: the reviewed draft is gone.
    await put('/admin/legal/terms/draft', admin.token, { title: 'Terms', body: 'Newer text' });
    const late = await call('POST', `/admin/legal/challenges/${challengeId}/confirm`, admin.token, {
      code: actionCode(t, SUPER),
    });
    expect(errorOf(late).code).toBe('legal.draft_changed');

    const stale = await put('/admin/legal/terms/draft', admin.token, {
      title: 'Terms',
      body: 'Old tab',
      revision: saved.draft.revision,
    });
    expect(errorOf(stale)).toMatchObject({ code: 'legal.draft_changed' });
  });

  it('tells candidates about Terms when asked, and only for Terms and Privacy', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const cookies = data<Detail>(
      await put('/admin/legal/cookies/draft', admin.token, { title: 'Cookies', body: 'Text' }),
    );
    const refused = await call('POST', '/admin/legal/cookies/publish', admin.token, {
      revision: cookies.draft.revision,
      notifyUsers: true,
    });
    expect(errorOf(refused).code).toBe('legal.cannot_notify');

    const terms = data<Detail>(
      await put('/admin/legal/terms/draft', admin.token, { title: 'Terms of service', body: 'v2' }),
    );
    const done = await publish(admin.token, 'terms', {
      revision: terms.draft.revision,
      notifyUsers: true,
    });
    expect(done.statusCode).toBe(200);
    const announcement = await t.prisma.announcement.findFirstOrThrow();
    expect(announcement).toMatchObject({
      title: 'We’ve updated our Terms of service',
      status: 'scheduled',
      email: true,
      push: false,
    });
    const version = await t.prisma.legalDocumentVersion.findFirstOrThrow({
      where: { documentKey: 'terms', version: 2 },
    });
    expect(version.usersNotified).toBe(true);
  });
});

describe('history and restore', () => {
  it('lists versions newest first, shows one, and restores it into the draft', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const first = data<Detail>(
      await put('/admin/legal/privacy/draft', admin.token, { title: 'Privacy policy', body: 'v2' }),
    );
    await publish(admin.token, 'privacy', { revision: first.draft.revision });

    const page = data<{ items: { version: number; isCurrent: boolean }[]; total: number }>(
      await call('GET', '/admin/legal/privacy/versions?pageSize=1', admin.token),
    );
    expect(page.total).toBe(2);
    expect(page.items).toEqual([expect.objectContaining({ version: 2, isCurrent: true })]);
    const one = data<{ body: string; isCurrent: boolean }>(
      await call('GET', '/admin/legal/privacy/versions/1', admin.token),
    );
    expect(one).toMatchObject({ isCurrent: false });
    expect(one.body).toContain('## The short version');
    expect((await call('GET', '/admin/legal/privacy/versions/9', admin.token)).statusCode).toBe(
      404,
    );

    const restored = data<Detail>(
      await call('POST', '/admin/legal/privacy/versions/1/restore', admin.token, {}),
    );
    expect(restored).toMatchObject({ status: 'draft', draft: { restoredFrom: 1 } });
    expect(data<{ version: number }>(await publicGet('/legal/privacy')).version).toBe(2);

    const republished = data<Detail>(
      await publish(admin.token, 'privacy', { revision: restored.draft.revision }),
    );
    expect(republished.publishedVersion).toBe(3);
    const third = await t.prisma.legalDocumentVersion.findFirstOrThrow({
      where: { documentKey: 'privacy', version: 3 },
    });
    expect(third.restoredFrom).toBe(1);
  });

  it('keeps published versions unchangeable in the database', async () => {
    await expect(
      t.prisma.legalDocumentVersion.updateMany({
        where: { documentKey: 'terms' },
        data: { body: 'tampered' },
      }),
    ).rejects.toThrow();
  });
});

describe('validation and audit', () => {
  it('refuses bodies over 100 KB and empty titles', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const big = await put('/admin/legal/terms/draft', admin.token, {
      title: 'Terms',
      body: 'é'.repeat(60 * 1024),
    });
    expect(big.statusCode).toBe(413);
    expect(errorOf(big)).toMatchObject({
      code: 'legal.too_large',
      meta: { maxBytes: 100 * 1024 },
    });
    const empty = await put('/admin/legal/terms/draft', admin.token, { title: '', body: 'x' });
    expect(empty.statusCode).toBe(400);
    expect((await call('GET', '/admin/legal/nope', admin.token)).statusCode).toBe(404);
  });

  it('audits drafts, codes, publishes and restores', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const saved = data<Detail>(
      await put('/admin/legal/terms/draft', admin.token, { title: 'Terms', body: 'v2' }),
    );
    await publish(admin.token, 'terms', { revision: saved.draft.revision });
    await call('POST', '/admin/legal/terms/versions/1/restore', admin.token, {});
    const actions = (
      await t.prisma.auditLog.findMany({
        where: { action: { startsWith: 'admin.legal.' } },
        orderBy: { createdAt: 'asc' },
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'admin.legal.draft_saved',
      'admin.legal.code_sent',
      'admin.legal.published',
      'admin.legal.restored',
    ]);
    const published = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.legal.published' },
    });
    expect(published.metadata).toMatchObject({ documentKey: 'terms', version: 2, title: 'Terms' });

    const log = data<{ items: { summary: string; area: string }[] }>(
      await call('GET', '/admin/audit-logs?area=legal', admin.token),
    );
    expect(log.items.map((item) => item.summary)).toContain('Published the Terms (version 2)');
  });
});
