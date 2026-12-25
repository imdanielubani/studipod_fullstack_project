import { describe, expect, it, vi } from 'vitest';

import { TEAM_ERROR_CODES as CODES } from '@/features/administrator-management/api/contract';
import { ME_ID } from '@tests/fixtures/administrator-management/mock-team-data';
import {
  MOCK_TEAM_CODE,
  MockTeamStore,
} from '@tests/fixtures/administrator-management/mock-team-store';
import { createMockAdministratorsApi } from '@tests/fixtures/administrator-management/mock-administrators-api';
import type { HttpClient } from '@/services/http/http-client';

import {
  DEFAULT_ROLE_QUERY,
  ROLES_ENDPOINTS,
  permissionCatalogueSchema,
  roleDetailSchema,
  rolePageSchema,
  teamChallengeSchema,
} from './contract';
import { createHttpRolesApi } from './http-roles-api';
import { createMockRolesApi } from '@tests/fixtures/role-management/mock-roles-api';

describe('http roles API', () => {
  it('builds addresses and sends the right bodies', async () => {
    expect(ROLES_ENDPOINTS.list(DEFAULT_ROLE_QUERY)).toBe('admin/roles');
    expect(ROLES_ENDPOINTS.list({ search: ' mod ', page: 2 })).toBe('admin/roles?q=mod&page=2');
    const request = vi.fn().mockResolvedValue({});
    const api = createHttpRolesApi({ request } as unknown as HttpClient);
    await api.listRoles(DEFAULT_ROLE_QUERY);
    await api.getCatalogue();
    await api.getRole('r1');
    await api.createRole({ name: 'Lead', description: ' ', permissions: ['users.view'] });
    await api.updateRole('r1', {
      name: 'Lead',
      description: 'Leads',
      permissions: ['users.view'],
      reason: 'why',
    });
    await api.deleteRole('r1', { reason: 'gone', reassignToRoleId: null });
    await api.deleteRole('r1', { reason: 'gone', reassignToRoleId: 'r2' });
    expect(request.mock.calls).toEqual([
      ['admin/roles', { authenticated: true, schema: rolePageSchema }],
      ['admin/roles/catalogue', { authenticated: true, schema: permissionCatalogueSchema }],
      ['admin/roles/r1', { authenticated: true, schema: roleDetailSchema }],
      [
        'admin/roles',
        {
          method: 'POST',
          authenticated: true,
          body: { name: 'Lead', description: '', permissions: ['users.view'] },
          schema: roleDetailSchema,
        },
      ],
      [
        'admin/roles/r1',
        {
          method: 'PATCH',
          authenticated: true,
          body: { name: 'Lead', description: 'Leads', permissions: ['users.view'], reason: 'why' },
          schema: teamChallengeSchema,
        },
      ],
      [
        'admin/roles/r1/delete',
        {
          method: 'POST',
          authenticated: true,
          body: { reason: 'gone' },
          schema: teamChallengeSchema,
        },
      ],
      [
        'admin/roles/r1/delete',
        {
          method: 'POST',
          authenticated: true,
          body: { reason: 'gone', reassignToRoleId: 'r2' },
          schema: teamChallengeSchema,
        },
      ],
    ]);
  });
});

function setup() {
  const store = new MockTeamStore();
  return {
    store,
    roles: createMockRolesApi({ latencyMs: 0, store }),
    admins: createMockAdministratorsApi({ latencyMs: 0, store }),
  };
}

describe('mock roles API', () => {
  it('lists built-in roles first, then A to Z, with counts', async () => {
    const { roles } = setup();
    const page = await roles.listRoles(DEFAULT_ROLE_QUERY);
    expect(page.items.map((r) => r.name)).toEqual([
      'Super Admin',
      'Content Editor',
      'Feed Moderator',
      'Moderator',
      'Support Agent',
    ]);
    expect(page.items[0]).toMatchObject({ isSystem: true, memberCount: 2, isYours: true });
  });

  it('keeps built-in and own roles read only', async () => {
    const { roles } = setup();
    expect((await roles.getRole('role-super-admin')).can).toEqual({ edit: false, delete: false });
    await expect(
      roles.updateRole('role-super-admin', {
        name: 'Boss',
        description: '',
        permissions: ['users.view'],
        reason: 'x',
      }),
    ).rejects.toMatchObject({ code: CODES.systemRole });
  });

  it('creates a role at once and saves changes after the code', async () => {
    const { roles, admins } = setup();
    const created = await roles.createRole({
      name: 'Support Lead',
      description: 'Leads support',
      permissions: ['tickets.view', 'tickets.assign'],
    });
    expect(created).toMatchObject({ memberCount: 0, permissionCount: 2 });
    await expect(
      roles.createRole({ name: 'support lead', description: '', permissions: ['users.view'] }),
    ).rejects.toMatchObject({ code: CODES.roleNameTaken });

    const challenge = await roles.updateRole(created.id, {
      name: 'Support Lead',
      description: '',
      permissions: ['tickets.view'],
      reason: 'Fewer rights',
    });
    expect((await roles.getRole(created.id)).permissionCount).toBe(2);
    await admins.confirmChallenge(challenge.challengeId, MOCK_TEAM_CODE);
    expect((await roles.getRole(created.id)).permissions).toEqual(['tickets.view']);
  });

  it('needs a role to move members to before deleting a role in use', async () => {
    const { roles, admins } = setup();
    await expect(
      roles.deleteRole('role-moderator', { reason: 'Merge', reassignToRoleId: null }),
    ).rejects.toMatchObject({ code: CODES.roleInUse, meta: { memberCount: 2 } });
    const challenge = await roles.deleteRole('role-moderator', {
      reason: 'Merge',
      reassignToRoleId: 'role-feed-moderator',
    });
    await admins.confirmChallenge(challenge.challengeId, MOCK_TEAM_CODE);
    await expect(roles.getRole('role-moderator')).rejects.toMatchObject({ code: CODES.notFound });
    expect((await admins.getAdministrator('adm-tunde')).roles.map((r) => r.name)).toEqual([
      'Feed Moderator',
    ]);
  });

  it('refuses permissions the editor doesn’t hold', async () => {
    const { roles, store } = setup();
    store.administrator(ME_ID).roleIds = ['role-support-agent'];
    await expect(
      roles.createRole({ name: 'Too much', description: '', permissions: ['users.manage'] }),
    ).rejects.toMatchObject({
      code: CODES.permissionNotHeld,
      meta: { permissions: ['users.manage'] },
    });
  });
});
