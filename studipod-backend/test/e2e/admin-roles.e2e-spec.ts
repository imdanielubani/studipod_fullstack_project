import { ALL_PERMISSION_KEYS } from '../../src/modules/admin/permissions/permission-catalogue';
import { createTestApp, resetState, type TestApp } from './support/test-app';
import {
  adminWith,
  caller,
  confirmTeam,
  data,
  errorOf,
  removeCustomRoles,
  roleWith,
} from './support/admin-team-helpers';

// Admin & Security › Roles & permissions against the database: the catalogue, creating,
// editing (members' access changes at once) and deleting roles, and the guard rails.

jest.setTimeout(180_000);

const SUPER = 'ada.lovelace@studipod.com';
const LEAD = 'mary.jackson@studipod.com';
const MEMBER = 'dorothy.vaughan@studipod.com';

interface Role {
  id: string;
  key: string;
  name: string;
  isSystem: boolean;
  memberCount: number;
  permissionCount: number;
  sensitivePermissionCount: number;
  isYours: boolean;
}
interface RoleDetail extends Role {
  permissions: string[];
  can: { edit: boolean; delete: boolean };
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

describe('reading roles', () => {
  it('lists built-in roles first with counts, and the grouped catalogue', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'agents', ['dashboard.view', 'users.manage'], 'Agents');
    const page = data<{ items: Role[]; total: number }>(
      await call('GET', '/admin/roles', admin.token),
    );
    expect(page.total).toBe(2);
    expect(page.items[0]).toMatchObject({
      key: 'super-admin',
      isSystem: true,
      memberCount: 1,
      permissionCount: ALL_PERMISSION_KEYS.length,
      isYours: true,
    });
    expect(page.items[1]).toMatchObject({
      name: 'Agents',
      isSystem: false,
      memberCount: 0,
      permissionCount: 2,
      sensitivePermissionCount: 1,
      isYours: false,
    });

    const catalogue = data<{
      groups: { key: string; permissions: { key: string; sensitive: boolean }[] }[];
      total: number;
    }>(await call('GET', '/admin/roles/catalogue', admin.token));
    expect(catalogue.total).toBe(ALL_PERMISSION_KEYS.length);
    expect(catalogue.groups.map((g) => g.key)).toContain('admin-security');

    const superRole = page.items[0]!;
    const detail = data<RoleDetail>(await call('GET', `/admin/roles/${superRole.id}`, admin.token));
    expect(detail.can).toEqual({ edit: false, delete: false });
    expect((await call('GET', '/admin/roles/nope', admin.token)).statusCode).toBe(404);
  });
});

describe('changing roles', () => {
  it('creates a role without a code, and refuses a name in use', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const created = await call('POST', '/admin/roles', admin.token, {
      name: 'Clinical Content Lead',
      description: 'Looks after exams.',
      permissions: ['exams.view', 'exams.manage', 'exams.view'],
    });
    expect(created.statusCode).toBe(201);
    expect(data<RoleDetail>(created)).toMatchObject({
      key: 'clinical-content-lead',
      permissions: ['exams.manage', 'exams.view'],
      can: { edit: true, delete: true },
    });
    const clash = await call('POST', '/admin/roles', admin.token, {
      name: 'clinical content lead',
      permissions: ['exams.view'],
    });
    expect(errorOf(clash).code).toBe('admin_team.role_name_taken');
    const unknown = await call('POST', '/admin/roles', admin.token, {
      name: 'Odd',
      permissions: ['made.up'],
    });
    expect(unknown.statusCode).toBe(400);
    expect(await t.prisma.auditLog.count({ where: { action: 'admin.team.role_created' } })).toBe(1);
  });

  it('edits a role with a code; members get the new permissions on their next request', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const roleId = await roleWith(t, 'agents', ['dashboard.view'], 'Agents');
    const member = await adminWith(t, MEMBER, 'Dorothy', 'Vaughan', ['agents']);
    expect((await call('GET', '/admin/audit-logs', member.token)).statusCode).toBe(403);

    const started = await call('PATCH', `/admin/roles/${roleId}`, admin.token, {
      name: 'Auditors',
      permissions: ['dashboard.view', 'audit.view'],
      reason: 'They review the audit log.',
    });
    expect((await confirmTeam(t, admin.token, SUPER, started)).statusCode).toBe(200);
    expect((await call('GET', '/admin/audit-logs', member.token)).statusCode).toBe(200);

    const entry = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.team.role_updated' },
    });
    expect(entry.metadata).toMatchObject({
      roleId,
      roleName: 'Auditors',
      previousName: 'Agents',
      added: ['audit.view'],
      removed: [],
      members: 1,
    });
  });

  it('deletes a role, moving its members to another', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const agents = await roleWith(t, 'agents', ['dashboard.view'], 'Agents');
    const viewers = await roleWith(t, 'viewers', ['dashboard.view', 'users.view'], 'Viewers');
    const member = await adminWith(t, MEMBER, 'Dorothy', 'Vaughan', ['agents']);

    const blocked = await call('POST', `/admin/roles/${agents}/delete`, admin.token, {
      reason: 'Merged.',
    });
    expect(errorOf(blocked)).toMatchObject({
      code: 'admin_team.role_in_use',
      meta: { memberCount: 1 },
    });

    const started = await call('POST', `/admin/roles/${agents}/delete`, admin.token, {
      reason: 'Merged.',
      reassignToRoleId: viewers,
    });
    expect((await confirmTeam(t, admin.token, SUPER, started)).statusCode).toBe(200);
    expect(await t.prisma.role.count({ where: { id: agents } })).toBe(0);
    const roles = await t.prisma.administratorRole.findMany({
      where: { administratorId: member.id },
    });
    expect(roles.map((r) => r.roleId)).toEqual([viewers]);
    expect((await call('GET', '/admin/users', member.token)).statusCode).toBe(200);
  });
});

describe('guard rails', () => {
  it('keeps built-in roles and your own role read-only', async () => {
    const admin = await adminWith(t, SUPER, 'Ada', 'Lovelace');
    const superRole = await t.prisma.role.findUniqueOrThrow({ where: { key: 'super-admin' } });
    const editSuper = await call('PATCH', `/admin/roles/${superRole.id}`, admin.token, {
      name: 'Owners',
      permissions: ['dashboard.view'],
      reason: 'x',
    });
    expect(errorOf(editSuper).code).toBe('admin_team.system_role');
    const deleteSuper = await call('POST', `/admin/roles/${superRole.id}/delete`, admin.token, {
      reason: 'x',
    });
    expect(errorOf(deleteSuper).code).toBe('admin_team.system_role');

    const leadRole = await roleWith(t, 'team-lead', ['admins.view', 'admins.manage', 'users.view']);
    const lead = await adminWith(t, LEAD, 'Mary', 'Jackson', ['team-lead']);
    const own = await call('PATCH', `/admin/roles/${leadRole}`, lead.token, {
      name: 'Team lead',
      permissions: ['admins.view', 'admins.manage', 'users.view', 'billing.view'],
      reason: 'x',
    });
    expect(errorOf(own).code).toBe('admin_team.own_role');
  });

  it('never adds permissions you lack', async () => {
    await adminWith(t, SUPER, 'Ada', 'Lovelace');
    await roleWith(t, 'team-lead', ['admins.view', 'admins.manage', 'users.view']);
    const agents = await roleWith(t, 'agents', ['users.view']);
    const lead = await adminWith(t, LEAD, 'Mary', 'Jackson', ['team-lead']);
    const created = await call('POST', '/admin/roles', lead.token, {
      name: 'Finance',
      permissions: ['billing.view'],
    });
    expect(errorOf(created)).toMatchObject({
      code: 'admin_team.permission_not_held',
      meta: { permissions: ['billing.view'] },
    });
    const edited = await call('PATCH', `/admin/roles/${agents}`, lead.token, {
      name: 'agents',
      permissions: ['users.view', 'audit.view'],
      reason: 'x',
    });
    expect(edited.statusCode).toBe(403);
    expect(errorOf(edited).code).toBe('admin_team.permission_not_held');
  });
});
