import { createTestApp, resetState, type TestApp } from './support/test-app';
import {
  actionCode,
  adminWith,
  caller,
  confirmTeam,
  data,
  errorOf,
  removeCustomRoles,
  roleWith,
  signIn,
} from './support/admin-team-helpers';

// Admin & Security › Admin users against the database: invitations end to end, role
// changes taking effect at once, suspension signing out, removal and the guard rails.

jest.setTimeout(180_000);

const SUPER = 'ada.lovelace@studipod.com';
const LEAD = 'mary.jackson@studipod.com';
const INVITEE = 'grace.hopper@studipod.com';
const NEW_PASSWORD = 'Copper-meadow-signal-47';

interface Row {
  id: string;
  fullName: string;
  email: string;
  status: string;
  roles: { id: string; key: string; name: string }[];
  invite: { expiresAt: string; expired: boolean } | null;
  isYou: boolean;
}
interface Detail extends Row {
  permissions: string[];
  invitedBy: { id: string; fullName: string } | null;
  sessions: { id: string }[];
  recentActivity: { summary: string }[];
  can: Record<string, boolean>;
}
interface Page {
  items: Row[];
  total: number;
  counts: Record<string, number>;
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

const superRoleId = async () =>
  (await t.prisma.role.findUniqueOrThrow({ where: { key: 'super-admin' } })).id;

function invitationToken(email: string): string {
  const message = t.email.to(email).at(-1);
  const match = /\/accept-invite\?token=([A-Za-z0-9_-]+)/.exec(message?.text ?? '');
  if (!match?.[1]) throw new Error(`No invitation link was emailed to ${email}`);
  return match[1];
}

async function invite(token: string, actorEmail: string, roleId: string, email = INVITEE) {
  const started = await call('POST', '/admin/administrators/invitations', token, {
    firstName: 'Grace',
    lastName: 'Hopper',
    email,
    roleId,
  });
  return confirmTeam(t, token, actorEmail, started);
}

describe('permissions', () => {
  it('reads with admins.view and changes with admins.manage', async () => {
    await roleWith(t, 'readers', ['admins.view']);
    const reader = await adminWith(t, LEAD, 'Mary', 'Jackson', ['readers']);
    const list = await call('GET', '/admin/administrators', reader.token);
    expect(list.statusCode).toBe(200);
    const roleId = await roleWith(t, 'agents', ['dashboard.view']);
    const started = await call('POST', '/admin/administrators/invitations', reader.token, {
      firstName: 'Grace',
      lastName: 'Hopper',
      email: INVITEE,
      roleId,
    });
    expect(started.statusCode).toBe(403);
    expect(errorOf(started).meta).toEqual({ required: ['admins.view', 'admins.manage'] });
  });
});

describe('invitations', () => {
  it('invites with a code, then the invitee sets a password and signs in with the role', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const roleId = await roleWith(
      t,
      'support-agent',
      ['dashboard.view', 'users.view'],
      'Support Agent',
    );

    const started = await call('POST', '/admin/administrators/invitations', admin.token, {
      firstName: ' Grace ',
      lastName: 'Hopper',
      email: 'Grace.Hopper@StudiPod.com',
      roleId,
    });
    expect(started.statusCode).toBe(200);
    expect(data<{ maskedEmail: string }>(started).maskedEmail).toBe('a••••@studipod.com');
    expect(await t.prisma.administrator.count({ where: { email: INVITEE } })).toBe(0);

    const confirmed = await confirmTeam(t, admin.token, SUPER, started);
    expect(confirmed.statusCode).toBe(200);
    const result = data<{ purpose: string; administratorId: string; roleId: string }>(confirmed);
    expect(result).toMatchObject({ purpose: 'invite', roleId });

    const list = data<Page>(await call('GET', '/admin/administrators?status=invited', admin.token));
    expect(list.items.map((row) => row.email)).toEqual([INVITEE]);
    expect(list.items[0]?.invite?.expired).toBe(false);
    expect(list.counts).toMatchObject({ all: 2, active: 1, invited: 1, suspended: 0, noRole: 0 });

    const token = invitationToken(INVITEE);
    const invitation = data<Record<string, unknown>>(
      await call('POST', '/admin/auth/invitations/validate', undefined, { token }),
    );
    expect(invitation).toMatchObject({
      email: INVITEE,
      firstName: 'Grace',
      lastName: 'Hopper',
      roles: ['Support Agent'],
      invitedBy: 'Ada Lovelace',
    });

    const weak = await call('POST', '/admin/auth/invitations/accept', undefined, {
      token,
      password: 'short',
    });
    expect(weak.statusCode).toBe(422);
    expect(errorOf(weak).code).toBe('PASSWORD_POLICY_VIOLATION');

    const accepted = await call('POST', '/admin/auth/invitations/accept', undefined, {
      token,
      password: NEW_PASSWORD,
    });
    expect(accepted.statusCode).toBe(204);
    const again = await call('POST', '/admin/auth/invitations/validate', undefined, { token });
    expect(again.statusCode).toBe(410);
    expect(errorOf(again).code).toBe('RESET_LINK_INVALID');

    const inviteeToken = await signIn(t, INVITEE, NEW_PASSWORD);
    expect((await call('GET', '/admin/administrators', inviteeToken)).statusCode).toBe(403);

    const detail = data<Detail>(
      await call('GET', `/admin/administrators/${result.administratorId}`, admin.token),
    );
    expect(detail).toMatchObject({
      status: 'active',
      invitedBy: { fullName: 'Ada Lovelace' },
      permissions: ['dashboard.view', 'users.view'],
    });
    expect(detail.sessions).toHaveLength(1);
    expect(detail.can).toMatchObject({ changeRole: true, suspend: true, remove: true });

    const actions = (
      await t.prisma.auditLog.findMany({
        where: { action: { startsWith: 'admin.team.' } },
        orderBy: { createdAt: 'asc' },
      })
    ).map((entry) => entry.action);
    expect(actions).toEqual([
      'admin.team.code_sent',
      'admin.team.invited',
      'admin.team.invitation_accepted',
    ]);
  });

  it('checks the address, and resends or withdraws an invitation', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const roleId = await roleWith(t, 'agents', ['dashboard.view']);

    const outside = await call('POST', '/admin/administrators/invitations', admin.token, {
      firstName: 'Grace',
      lastName: 'Hopper',
      email: 'grace@example.com',
      roleId,
    });
    expect(outside.statusCode).toBe(400);
    expect(errorOf(outside).details?.[0]?.field).toBe('email');

    const taken = await call('POST', '/admin/administrators/invitations', admin.token, {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: SUPER,
      roleId,
    });
    expect(errorOf(taken).code).toBe('admin_team.email_taken');

    const { administratorId: id } = data<{ administratorId: string }>(
      await invite(admin.token, SUPER, roleId),
    );
    const first = invitationToken(INVITEE);
    const resent = await call('POST', `/admin/administrators/${id}/invitation/resend`, admin.token);
    expect(resent.statusCode).toBe(200);
    expect(invitationToken(INVITEE)).not.toBe(first);
    const old = await call('POST', '/admin/auth/invitations/validate', undefined, { token: first });
    expect(old.statusCode).toBe(410);

    const suspend = await call('POST', `/admin/administrators/${id}/suspend`, admin.token, {
      reason: 'Test',
    });
    expect(errorOf(suspend).code).toBe('admin_team.invalid_state');

    const revoked = await call(
      'POST',
      `/admin/administrators/${id}/invitation/revoke`,
      admin.token,
    );
    expect(revoked.statusCode).toBe(204);
    expect(await t.prisma.administrator.count({ where: { email: INVITEE } })).toBe(0);
    const link = await call('POST', '/admin/auth/invitations/validate', undefined, {
      token: invitationToken(INVITEE),
    });
    expect(link.statusCode).toBe(410);
  });

  it('asks again after a wrong code', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const roleId = await roleWith(t, 'agents', ['dashboard.view']);
    const started = await call('POST', '/admin/administrators/invitations', admin.token, {
      firstName: 'Grace',
      lastName: 'Hopper',
      email: INVITEE,
      roleId,
    });
    const { challengeId } = data<{ challengeId: string }>(started);
    const right = actionCode(t, SUPER);
    const wrong = await call('POST', `/admin/team/challenges/${challengeId}/confirm`, admin.token, {
      code: right === '000000' ? '111111' : '000000',
    });
    expect(wrong.statusCode).toBe(400);
    expect(errorOf(wrong)).toMatchObject({
      code: 'CODE_INCORRECT',
      meta: { attemptsRemaining: 4 },
    });
    const ok = await call('POST', `/admin/team/challenges/${challengeId}/confirm`, admin.token, {
      code: right,
    });
    expect(ok.statusCode).toBe(200);
  });
});

describe('roles and status', () => {
  it('applies a role change on the next request', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'agents', ['dashboard.view']);
    const auditors = await roleWith(t, 'auditors', ['dashboard.view', 'audit.view'], 'Auditors');
    const lead = await adminWith(t, LEAD, 'Mary', 'Jackson', ['agents']);
    expect((await call('GET', '/admin/audit-logs', lead.token)).statusCode).toBe(403);

    const started = await call('POST', `/admin/administrators/${lead.id}/role`, admin.token, {
      roleId: auditors,
      reason: 'Joins the audit team.',
    });
    expect((await confirmTeam(t, admin.token, SUPER, started)).statusCode).toBe(200);
    // Same access token: permissions are read on every request.
    expect((await call('GET', '/admin/audit-logs', lead.token)).statusCode).toBe(200);

    const entry = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.team.role_changed' },
    });
    expect(entry.metadata).toMatchObject({
      targetAdministratorId: lead.id,
      name: 'Mary Jackson',
      roleName: 'Auditors',
      previousRoles: ['agents'],
      reason: 'Joins the audit team.',
    });
  });

  it('suspends (signing out everywhere), reactivates and removes', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'agents', ['dashboard.view']);
    const lead = await adminWith(t, LEAD, 'Mary', 'Jackson', ['agents']);

    const suspend = await call('POST', `/admin/administrators/${lead.id}/suspend`, admin.token, {
      reason: 'Left the company.',
    });
    expect((await confirmTeam(t, admin.token, SUPER, suspend)).statusCode).toBe(200);
    expect((await call('GET', '/admin/test-probe/dashboard', lead.token)).statusCode).toBe(401);
    const signInAgain = await call('POST', '/admin/auth/sign-in', undefined, {
      email: LEAD,
      password: 'violet-harbour-lantern-92',
    });
    expect(signInAgain.statusCode).not.toBe(200);
    const suspended = data<Detail>(
      await call('GET', `/admin/administrators/${lead.id}`, admin.token),
    );
    expect(suspended).toMatchObject({
      status: 'suspended',
      can: { reactivate: true, suspend: false },
    });

    const reactivate = await call(
      'POST',
      `/admin/administrators/${lead.id}/reactivate`,
      admin.token,
      {
        reason: 'Back.',
      },
    );
    expect((await confirmTeam(t, admin.token, SUPER, reactivate)).statusCode).toBe(200);
    const leadToken = await signIn(t, LEAD);
    expect((await call('GET', '/admin/test-probe/dashboard', leadToken)).statusCode).toBe(200);

    const remove = await call('POST', `/admin/administrators/${lead.id}/remove`, admin.token, {
      reason: 'Contract ended.',
    });
    expect((await confirmTeam(t, admin.token, SUPER, remove)).statusCode).toBe(200);
    expect((await call('GET', '/admin/test-probe/dashboard', leadToken)).statusCode).toBe(401);
    expect((await call('GET', `/admin/administrators/${lead.id}`, admin.token)).statusCode).toBe(
      404,
    );
    const list = data<Page>(await call('GET', '/admin/administrators', admin.token));
    expect(list.items.map((row) => row.email)).toEqual([SUPER]);

    // A removed administrator can be invited again.
    const agents = (await t.prisma.role.findUniqueOrThrow({ where: { key: 'agents' } })).id;
    const again = await invite(admin.token, SUPER, agents, LEAD);
    expect(data<{ administratorId: string }>(again).administratorId).toBe(lead.id);

    const actions = (
      await t.prisma.auditLog.findMany({ where: { action: { startsWith: 'admin.team.' } } })
    ).map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'admin.team.suspended',
        'admin.team.reactivated',
        'admin.team.removed',
        'admin.team.invited',
      ]),
    );
  });
});

describe('guard rails', () => {
  it('never changes your own access', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const roleId = await roleWith(t, 'agents', ['dashboard.view']);
    for (const [path, body] of [
      ['role', { roleId, reason: 'x' }],
      ['suspend', { reason: 'x' }],
      ['remove', { reason: 'x' }],
    ] as const) {
      const response = await call(
        'POST',
        `/admin/administrators/${admin.id}/${path}`,
        admin.token,
        body,
      );
      expect(errorOf(response).code).toBe('admin_team.not_yourself');
    }
    const me = data<Detail>(await call('GET', `/admin/administrators/${admin.id}`, admin.token));
    expect(me.isYou).toBe(true);
    expect(me.can).toMatchObject({ changeRole: false, suspend: false, remove: false });
  });

  it('leaves Super Admin to Super Admins and never gives permissions you lack', async () => {
    const superAdmin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'team-lead', ['admins.view', 'admins.manage', 'dashboard.view']);
    const finance = await roleWith(t, 'finance', ['billing.view']);
    const lead = await adminWith(t, LEAD, 'Mary', 'Jackson', ['team-lead']);

    const suspendSuper = await call(
      'POST',
      `/admin/administrators/${superAdmin.id}/suspend`,
      lead.token,
      { reason: 'x' },
    );
    expect(suspendSuper.statusCode).toBe(403);
    expect(errorOf(suspendSuper).code).toBe('admin_team.super_admin_only');

    const giveSuper = await call('POST', '/admin/administrators/invitations', lead.token, {
      firstName: 'Grace',
      lastName: 'Hopper',
      email: INVITEE,
      roleId: await superRoleId(),
    });
    expect(errorOf(giveSuper).code).toBe('admin_team.super_admin_only');

    const giveFinance = await call('POST', '/admin/administrators/invitations', lead.token, {
      firstName: 'Grace',
      lastName: 'Hopper',
      email: INVITEE,
      roleId: finance,
    });
    expect(giveFinance.statusCode).toBe(403);
    expect(errorOf(giveFinance)).toMatchObject({
      code: 'admin_team.permission_not_held',
      meta: { permissions: ['billing.view'] },
    });
  });

  it('checks again at confirmation: a suspended Super Admin can’t finish their change', async () => {
    const ada = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const mary = await adminWith(t, LEAD, 'Mary', 'Jackson');
    // Both Super Admins try to suspend each other; Ada confirms first.
    const byMary = await call('POST', `/admin/administrators/${ada.id}/suspend`, mary.token, {
      reason: 'x',
    });
    expect(byMary.statusCode).toBe(200);
    const byAda = await call('POST', `/admin/administrators/${mary.id}/suspend`, ada.token, {
      reason: 'x',
    });
    expect((await confirmTeam(t, ada.token, SUPER, byAda)).statusCode).toBe(200);
    const late = await confirmTeam(t, mary.token, LEAD, byMary);
    expect(late.statusCode).toBe(401);
    expect(
      await t.prisma.administrator.count({
        where: { status: 'ACTIVE', passwordHash: { not: null } },
      }),
    ).toBe(1);
  });
});
