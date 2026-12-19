import { TEAM_ERROR_CODES as CODES } from '@/features/administrator-management/api/contract';
import {
  ALL_PERMISSIONS,
  MOCK_CATALOGUE,
  SENSITIVE_PERMISSIONS,
  type MockRole,
} from '@/features/administrator-management/api/mock-team-data';
import {
  checkReason,
  fail,
  sharedMockTeam,
  validation,
  type MockTeamStore,
} from '@/features/administrator-management/api/mock-team-store';

import {
  ROLE_LIMITS,
  type RoleDetail,
  type RoleInput,
  type RoleListQuery,
  type RoleRow,
  type RolesApi,
} from './contract';

/**
 * Development-only roles API (NEXT_PUBLIC_AUTH_MOCK=true), sharing its team with the mock
 * administrators API. 20 a page, built-in roles first then A to Z.
 */
const DEFAULT_LATENCY_MS = 400;
const PAGE_SIZE = 20;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function members(store: MockTeamStore, role: MockRole) {
  return store.administrators.filter((a) => a.roleIds.includes(role.id));
}

function rowOf(store: MockTeamStore, role: MockRole): RoleRow {
  return {
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    memberCount: members(store, role).length,
    permissionCount: role.permissions.length,
    sensitivePermissionCount: role.permissions.filter((p) => SENSITIVE_PERMISSIONS.has(p)).length,
    updatedAt: role.updatedAt,
    isYours: store.me().roleIds.includes(role.id),
  };
}

function detailOf(store: MockTeamStore, role: MockRole): RoleDetail {
  const row = rowOf(store, role);
  const canChange = store.myPermissions().has('admins.manage') && !role.isSystem && !row.isYours;
  return {
    ...row,
    permissions: [...role.permissions].sort(),
    can: { edit: canChange, delete: canChange },
  };
}

function checkInput(store: MockTeamStore, input: RoleInput, exceptId: string | null) {
  const name = input.name.trim();
  if (name.length < ROLE_LIMITS.nameMin || name.length > ROLE_LIMITS.nameMax) validation('name');
  const description = input.description.trim();
  if (description.length > ROLE_LIMITS.description) validation('description');
  const permissions = [...new Set(input.permissions)];
  if (permissions.length === 0 || permissions.some((p) => !ALL_PERMISSIONS.includes(p))) {
    validation('permissions');
  }
  const taken = store.roles.some(
    (r) => r.id !== exceptId && r.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) fail(409, CODES.roleNameTaken, 'A role with this name already exists.');
  store.checkGrantable(permissions);
  return { name, description: description || null, permissions };
}

function editable(store: MockTeamStore, id: string): MockRole {
  const role = store.role(id);
  if (role.isSystem) fail(409, CODES.systemRole, 'Built-in roles can’t be changed.');
  if (store.me().roleIds.includes(role.id)) {
    fail(409, CODES.ownRole, 'You can’t edit a role you hold.');
  }
  return role;
}

function list(store: MockTeamStore, query: RoleListQuery) {
  const term = query.search.trim().toLowerCase();
  const shown = store.roles
    .filter((r) => !term || r.name.toLowerCase().includes(term))
    .sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name));
  const start = (query.page - 1) * PAGE_SIZE;
  return {
    items: shown.slice(start, start + PAGE_SIZE).map((r) => rowOf(store, r)),
    total: shown.length,
    page: query.page,
    pageSize: PAGE_SIZE,
  };
}

export function createMockRolesApi({
  latencyMs = DEFAULT_LATENCY_MS,
  store = sharedMockTeam(),
}: { latencyMs?: number; store?: MockTeamStore } = {}): RolesApi {
  const run = async <T>(work: () => T): Promise<T> => {
    await delay(latencyMs);
    return work();
  };
  return {
    listRoles: (query) => run(() => list(store, query)),
    getCatalogue: () =>
      run(() => ({ groups: MOCK_CATALOGUE.map((g) => ({ ...g })), total: ALL_PERMISSIONS.length })),
    getRole: (id) => run(() => detailOf(store, store.role(id))),
    createRole: (input) =>
      run(() => {
        const checked = checkInput(store, input, null);
        const role: MockRole = {
          id: store.nextId('role'),
          key: checked.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          isSystem: false,
          updatedAt: new Date().toISOString(),
          ...checked,
        };
        store.roles.push(role);
        return detailOf(store, role);
      }),
    updateRole: (id, input) =>
      run(() => {
        const role = editable(store, id);
        const checked = checkInput(store, input, id);
        checkReason(input.reason);
        return store.challenge({
          purpose: 'update_role',
          apply: () => {
            Object.assign(role, checked, { updatedAt: new Date().toISOString() });
            return { purpose: 'update_role', administratorId: null, roleId: role.id };
          },
        });
      }),
    deleteRole: (id, { reason, reassignToRoleId }) =>
      run(() => {
        const role = editable(store, id);
        checkReason(reason);
        const holders = members(store, role);
        const target = reassignToRoleId ? store.role(reassignToRoleId) : null;
        if (holders.length > 0 && (!target || target.id === role.id)) {
          fail(409, CODES.roleInUse, 'Choose a role to move its members to.', {
            memberCount: holders.length,
          });
        }
        if (target) store.checkGrantable(target.permissions);
        return store.challenge({
          purpose: 'delete_role',
          apply: () => {
            for (const admin of holders) {
              admin.roleIds = [
                ...new Set(admin.roleIds.map((r) => (r === role.id ? (target?.id ?? r) : r))),
              ];
            }
            store.roles.splice(store.roles.indexOf(role), 1);
            return { purpose: 'delete_role', administratorId: null, roleId: role.id };
          },
        });
      }),
  };
}
