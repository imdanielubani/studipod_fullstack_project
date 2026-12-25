import { createTestApp, resetState, type TestApp } from './support/test-app';
import {
  adminWith,
  caller,
  data,
  errorOf,
  removeCustomRoles,
  roleWith,
} from './support/admin-team-helpers';

// Admin & Security › Audit log against the database: filters, plain-words rows, the detail
// with secrets hidden, and the CSV export (itself audited).

jest.setTimeout(120_000);

const SUPER = 'ada.lovelace@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const USER_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

interface Row {
  id: string;
  action: string;
  area: string;
  areaLabel: string;
  summary: string;
  outcome: string;
  administrator: { id: string; fullName: string; initials: string } | null;
  email: string | null;
  target: { type: string; id: string; label: string; href: string | null } | null;
  device: string | null;
  location: string | null;
}
interface Page {
  items: Row[];
  total: number;
  page: number;
  pageSize: number;
}

let t: TestApp;
let call: ReturnType<typeof caller>;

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
});

async function seedEvents(adminId: string): Promise<void> {
  const at = (iso: string) => new Date(iso);
  await t.prisma.auditLog.createMany({
    data: [
      {
        action: 'admin.auth.sign_in.failed',
        outcome: 'FAILURE',
        email: 'someone@studipod.com',
        ipAddress: '203.0.113.9',
        createdAt: at('2026-11-30T09:00:00Z'),
      },
      {
        action: 'admin.users.blocked',
        outcome: 'SUCCESS',
        administratorId: adminId,
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        location: 'Lagos, NG',
        metadata: { userId: USER_ID, reason: 'spam' },
        createdAt: at('2026-12-02T10:00:00Z'),
      },
      {
        action: 'admin.feed.changed',
        outcome: 'SUCCESS',
        administratorId: adminId,
        metadata: { item: 'POST-42', action: 'Hid post', code: '123456', token: 'secret' },
        createdAt: at('2026-12-03T10:00:00Z'),
      },
    ],
  });
}

describe('GET /admin/audit-logs', () => {
  it('needs audit.view', async () => {
    await roleWith(t, 'viewer', ['dashboard.view']);
    const viewer = await adminWith(t, VIEWER, 'Katherine', 'Johnson', ['viewer']);
    const response = await call('GET', '/admin/audit-logs', viewer.token);
    expect(response.statusCode).toBe(403);
    expect(errorOf(response).meta).toEqual({ required: ['audit.view'] });
    expect((await call('GET', '/admin/audit-logs')).statusCode).toBe(401);
  });

  it('lists newest first in plain words with links, and filters', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await seedEvents(admin.id);

    const all = data<Page>(await call('GET', '/admin/audit-logs?pageSize=50', admin.token));
    // Signing in wrote events too; the seeded ones are the oldest.
    expect(all.items[0]?.action).toBe('admin.auth.sign_in.succeeded');
    const blocked = all.items.find((row) => row.action === 'admin.users.blocked');
    expect(blocked).toMatchObject({
      area: 'users',
      areaLabel: 'Users',
      summary: 'Blocked usr_1a2c3d4e',
      outcome: 'success',
      administrator: { id: admin.id, fullName: 'Ada Lovelace', initials: 'AL' },
      target: { type: 'user', id: USER_ID, label: 'usr_1a2c3d4e', href: `/users/${USER_ID}` },
      device: 'Chrome on Windows',
      location: 'Lagos, NG',
    });
    const feed = all.items.find((row) => row.action === 'admin.feed.changed');
    expect(feed?.summary).toBe('Hid post POST-42');
    expect(feed?.target).toEqual({
      type: 'feed_item',
      id: 'POST-42',
      label: 'POST-42',
      href: null,
    });

    const failures = data<Page>(
      await call('GET', '/admin/audit-logs?area=auth&outcome=failure', admin.token),
    );
    expect(failures.items.map((row) => row.action)).toEqual(['admin.auth.sign_in.failed']);
    expect(failures.items[0]).toMatchObject({
      administrator: null,
      email: 'someone@studipod.com',
      summary: 'Sign-in failed: wrong email or password',
    });

    const byTarget = data<Page>(
      await call('GET', `/admin/audit-logs?targetType=user&targetId=${USER_ID}`, admin.token),
    );
    expect(byTarget.items.map((row) => row.action)).toEqual(['admin.users.blocked']);

    const days = data<Page>(
      await call('GET', '/admin/audit-logs?from=2026-12-01&to=2026-12-02', admin.token),
    );
    expect(days.items.map((row) => row.action)).toEqual(['admin.users.blocked']);

    const byName = data<Page>(await call('GET', '/admin/audit-logs?q=ada%20lovelace', admin.token));
    expect(byName.items.every((row) => row.administrator?.id === admin.id)).toBe(true);
    expect(byName.items.length).toBeGreaterThanOrEqual(2);

    const mine = data<Page>(
      await call(
        'GET',
        `/admin/audit-logs?administratorId=${admin.id}&pageSize=1&page=2`,
        admin.token,
      ),
    );
    expect(mine).toMatchObject({ page: 2, pageSize: 1 });
    expect(mine.items).toHaveLength(1);
    expect(mine.total).toBeGreaterThanOrEqual(3);
  });

  it('rejects filters that are not offered', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    for (const query of [
      'area=payments',
      'outcome=maybe',
      'from=12-01-2026',
      `targetId=${USER_ID}`,
    ]) {
      const response = await call('GET', `/admin/audit-logs?${query}`, admin.token);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
  });
});

describe('GET /admin/audit-logs/filters and /:id', () => {
  it('offers the areas and the administrators in the log', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const filters = data<{
      areas: { key: string }[];
      targetTypes: { key: string }[];
      administrators: { id: string; fullName: string }[];
    }>(await call('GET', '/admin/audit-logs/filters', admin.token));
    expect(filters.areas.map((a) => a.key)).toEqual(
      expect.arrayContaining(['auth', 'team', 'other']),
    );
    expect(filters.targetTypes.map((a) => a.key)).toContain('administrator');
    expect(filters.administrators).toEqual([
      expect.objectContaining({ id: admin.id, fullName: 'Ada Lovelace' }),
    ]);
  });

  it('shows one entry with its details, secrets hidden', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await seedEvents(admin.id);
    const entry = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.feed.changed' },
    });
    const detail = data<Row & { metadata: Record<string, unknown> }>(
      await call('GET', `/admin/audit-logs/${entry.id}`, admin.token),
    );
    expect(detail.metadata).toEqual({
      item: 'POST-42',
      action: 'Hid post',
      code: '[hidden]',
      token: '[hidden]',
    });
    expect((await call('GET', '/admin/audit-logs/not-an-id', admin.token)).statusCode).toBe(404);
    expect((await call('GET', `/admin/audit-logs/${USER_ID}`, admin.token)).statusCode).toBe(404);
  });
});

describe('GET /admin/audit-logs/export', () => {
  it('sends the filtered log as CSV and records the export', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await seedEvents(admin.id);
    const response = await call('GET', '/admin/audit-logs/export?area=users', admin.token);
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain('audit-log.csv');
    expect(response.headers['x-total-rows']).toBe('1');
    expect(response.headers['x-truncated']).toBe('false');
    const lines = response.body.trim().split('\r\n');
    expect(lines[0]).toBe(
      'Time (UTC),Administrator,Administrator email,Action,Summary,Area,Outcome,Target,Email entered,IP address,Location,Device',
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      '2026-12-02 10:00:00,Ada Lovelace,ada.lovelace@studipod.com,admin.users.blocked,Blocked usr_1a2c3d4e,Users,Success,usr_1a2c3d4e,,,"Lagos, NG",Chrome on Windows',
    );

    const exported = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.audit.exported' },
    });
    expect(exported).toMatchObject({ administratorId: admin.id, outcome: 'SUCCESS' });
    expect(exported.metadata).toMatchObject({
      filters: { area: 'users' },
      rows: 1,
      truncated: false,
    });
  });
});
