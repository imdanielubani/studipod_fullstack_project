import { HIDDEN, areaOf, redact, summarise, targetOf } from './audit-log-views';
import { whereOf } from './admin-audit-logs.service';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

describe('areaOf', () => {
  it.each([
    ['admin.auth.sign_in.failed', 'auth'],
    ['admin.account.photo_updated', 'account'],
    ['admin.team.invited', 'team'],
    ['catalogue.exam.added', 'catalogue'],
    ['admin.feed.changed', 'feed'],
    ['admin.support.replied', 'support'],
    ['admin.audit.exported', 'audit'],
    ['something.new', 'other'],
  ])('puts %s in %s', (action, area) => {
    expect(areaOf(action).key).toBe(area);
  });
});

describe('summarise', () => {
  it('words sign-in failures and codes', () => {
    expect(summarise('admin.auth.sign_in.failed', null, null)).toBe(
      'Sign-in failed: wrong email or password',
    );
    expect(summarise('admin.users.code_sent', null, null)).toBe('Confirmation code sent');
    expect(summarise('admin.team.code_failed', null, null)).toBe('Wrong confirmation code entered');
  });

  it('reuses the dashboard lines', () => {
    expect(summarise('admin.auth.sign_in.succeeded', null, 'Lagos, NG')).toBe(
      'Signed in from Lagos, NG',
    );
    expect(summarise('admin.users.blocked', { userId: ID }, null)).toBe('Blocked usr_1a2c3d4e');
  });

  it('names people and roles in team events', () => {
    const metadata = { name: 'Grace Hopper', roleName: 'Support Agent' };
    expect(summarise('admin.team.invited', metadata, null)).toBe(
      'Invited Grace Hopper as Support Agent',
    );
    expect(summarise('admin.team.role_changed', metadata, null)).toBe(
      'Changed the role of Grace Hopper to Support Agent',
    );
    expect(summarise('admin.team.suspended', {}, null)).toBe('Suspended an administrator');
    expect(summarise('admin.team.role_deleted', metadata, null)).toBe(
      'Deleted the role Support Agent',
    );
  });

  it('uses the feed action and item, then falls back to the event name', () => {
    expect(summarise('admin.feed.changed', { action: 'Hid post', item: 'POST-42' }, null)).toBe(
      'Hid post POST-42',
    );
    expect(summarise('admin.feed.posting_paused', null, null)).toBe('Posting paused');
  });
});

describe('targetOf', () => {
  it('links candidates, groups, reports, administrators and roles', () => {
    expect(targetOf('admin.users.blocked', { userId: ID })).toEqual({
      type: 'user',
      id: ID,
      label: 'usr_1a2c3d4e',
      href: `/users/${ID}`,
    });
    expect(targetOf('admin.groups.suspended', { groupId: ID, name: 'Final FRCA' })?.href).toBe(
      `/groups/${ID}`,
    );
    expect(targetOf('admin.moderation.closed', { caseId: ID, case: 'RPT-2001' })?.label).toBe(
      'RPT-2001',
    );
    expect(
      targetOf('admin.team.suspended', { targetAdministratorId: ID, name: 'Grace Hopper' }),
    ).toMatchObject({ type: 'administrator', label: 'Grace Hopper' });
    expect(targetOf('admin.team.role_created', { roleId: ID, roleName: 'Support' })?.href).toBe(
      `/roles-permissions/${ID}`,
    );
  });

  it('treats sessionId as a study session only on Bookings events', () => {
    expect(targetOf('admin.auth.sign_out', { sessionId: ID })).toBeNull();
    expect(targetOf('admin.bookings.session_cancelled', { sessionId: ID })?.href).toBe(
      `/bookings/${ID}`,
    );
  });

  it('names feed items without a link', () => {
    expect(targetOf('admin.feed.changed', { item: 'REEL-7' })).toEqual({
      type: 'feed_item',
      id: 'REEL-7',
      label: 'REEL-7',
      href: null,
    });
    expect(targetOf('admin.auth.sign_in.failed', null)).toBeNull();
  });
});

describe('redact', () => {
  it('hides secrets at any depth and keeps everything else', () => {
    expect(
      redact({
        code: '123456',
        countryCode: 'NG',
        accessRequestToken: 'abc',
        nested: { newPassword: 'x', list: [{ secretKey: 'y', ok: 1 }] },
        rule: 'TOO_SHORT',
      }),
    ).toEqual({
      code: HIDDEN,
      countryCode: 'NG',
      accessRequestToken: HIDDEN,
      nested: { newPassword: HIDDEN, list: [{ secretKey: HIDDEN, ok: 1 }] },
      rule: 'TOO_SHORT',
    });
  });
});

describe('whereOf', () => {
  it('is empty without filters', () => {
    expect(whereOf({})).toEqual({});
  });

  it('combines the filters, with whole UTC days', () => {
    const where = whereOf({
      administratorId: ID,
      outcome: 'failure',
      from: '2026-12-01',
      to: '2026-12-19',
      area: 'auth',
      targetType: 'session',
      targetId: ID,
    });
    expect(where.AND).toEqual(
      expect.arrayContaining([
        { administratorId: ID },
        { outcome: 'FAILURE' },
        { createdAt: { gte: new Date('2026-12-01T00:00:00.000Z') } },
        { createdAt: { lt: new Date('2026-12-20T00:00:00.000Z') } },
        { OR: [{ action: { startsWith: 'admin.auth.' } }] },
        {
          OR: [{ metadata: { path: ['sessionId'], equals: ID } }],
          action: { startsWith: 'admin.bookings.' },
        },
      ]),
    );
  });

  it('finds "other" as everything outside the named areas', () => {
    const where = whereOf({ area: 'other' });
    const [other] = where.AND as { AND: unknown[] }[];
    expect(other?.AND).toContainEqual({ NOT: { action: { startsWith: 'admin.auth.' } } });
  });

  it('searches every word of a name', () => {
    const [search] = whereOf({ q: 'Ada Lovelace' }).AND as { OR: unknown[] }[];
    expect(search?.OR).toHaveLength(3);
    expect(JSON.stringify(search)).toContain('Lovelace');
  });
});
