import { z } from 'zod';

import {
  teamChallengeSchema,
  type TeamChallenge,
} from '@/features/administrator-management/api/contract';

/**
 * Platform › Admin & Security › Roles & permissions. Implemented in studipod-backend under
 * /api/v1/admin/roles. Reading needs admins.view; changes need admins.manage too. Creating a
 * role needs no code (it has no members yet); saving changes and deleting a role email the
 * acting administrator a 6-digit code, confirmed at /admin/team/challenges/{id}/confirm.
 * Built-in roles (Super Admin) can't be changed, nobody edits a role they hold, and nobody
 * gives permissions they don't hold themselves.
 */
const enc = encodeURIComponent;

export const ROLE_LIMITS = {
  nameMin: 2,
  nameMax: 60,
  description: 300,
  reason: 1000,
  search: 100,
} as const;

export type RoleListQuery = { search: string; page: number };
export const DEFAULT_ROLE_QUERY: RoleListQuery = { search: '', page: 1 };

function listQuery({ search, page }: RoleListQuery): string {
  const params = new URLSearchParams();
  const term = search.trim();
  if (term) params.set('q', term);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const ROLES_ENDPOINTS = {
  list: (query: RoleListQuery) => `admin/roles${listQuery(query)}`,
  catalogue: 'admin/roles/catalogue',
  role: (id: string) => `admin/roles/${enc(id)}`,
  create: 'admin/roles',
  delete: (id: string) => `admin/roles/${enc(id)}/delete`,
} as const;

const iso = z.string();
const count = z.number().int().min(0);

export const roleRowSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  memberCount: count,
  permissionCount: count,
  sensitivePermissionCount: count,
  updatedAt: iso,
  /** The signed-in administrator holds this role. */
  isYours: z.boolean(),
});
export type RoleRow = z.infer<typeof roleRowSchema>;

export const rolePageSchema = z.object({
  items: z.array(roleRowSchema),
  total: count,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type RolePage = z.infer<typeof rolePageSchema>;

export const roleDetailSchema = roleRowSchema.extend({
  permissions: z.array(z.string()),
  can: z.object({ edit: z.boolean(), delete: z.boolean() }),
});
export type RoleDetail = z.infer<typeof roleDetailSchema>;

export const permissionSchema = z.object({
  key: z.string(),
  description: z.string(),
  sensitive: z.boolean(),
});
export type Permission = z.infer<typeof permissionSchema>;

export const permissionGroupSchema = z.object({
  key: z.string(),
  label: z.string(),
  permissions: z.array(permissionSchema),
});
export type PermissionGroup = z.infer<typeof permissionGroupSchema>;

export const permissionCatalogueSchema = z.object({
  groups: z.array(permissionGroupSchema),
  total: count,
});
export type PermissionCatalogue = z.infer<typeof permissionCatalogueSchema>;

export type RoleInput = { name: string; description: string; permissions: ReadonlyArray<string> };

export { teamChallengeSchema };
export type { TeamChallenge };

export interface RolesApi {
  listRoles(query: RoleListQuery): Promise<RolePage>;
  getCatalogue(): Promise<PermissionCatalogue>;
  getRole(id: string): Promise<RoleDetail>;
  /** No code: a new role has no members. */
  createRole(input: RoleInput): Promise<RoleDetail>;
  updateRole(id: string, input: RoleInput & { reason: string }): Promise<TeamChallenge>;
  /** reassignToRoleId is required while the role has members. */
  deleteRole(
    id: string,
    input: { reason: string; reassignToRoleId: string | null },
  ): Promise<TeamChallenge>;
}
