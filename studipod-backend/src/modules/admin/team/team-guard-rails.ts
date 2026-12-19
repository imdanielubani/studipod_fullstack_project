// The rules every change in Admin users and Roles & permissions must pass. Pure functions:
// the services load what they need and call these again when the emailed code is confirmed.

import { SUPER_ADMIN_ROLE } from '../permissions/permission-catalogue';
import {
  notYourself,
  ownRole,
  permissionNotHeld,
  superAdminOnly,
  systemRole,
} from './admin-team.errors';

/** The administrator making a change. */
export interface TeamActor {
  readonly id: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface RoleFacts {
  readonly key: string;
  readonly isSystem: boolean;
  readonly permissionKeys: readonly string[];
}

export const isSuperAdmin = (roles: readonly string[]): boolean =>
  roles.includes(SUPER_ADMIN_ROLE.key);

/** Permissions in the list that the actor doesn't hold, sorted. */
export function notHeld(actor: TeamActor, permissions: readonly string[]): string[] {
  return [...new Set(permissions.filter((key) => !actor.permissions.includes(key)))].sort();
}

/**
 * Giving someone a role: only a Super Admin gives Super Admin, and nobody gives a role
 * with permissions they don't have themselves (no way to raise anyone above yourself).
 */
export function assertCanAssign(actor: TeamActor, role: RoleFacts): void {
  if (role.key === SUPER_ADMIN_ROLE.key && !isSuperAdmin(actor.roles)) throw superAdminOnly();
  const missing = notHeld(actor, role.permissionKeys);
  if (missing.length > 0) throw permissionNotHeld(missing);
}

/** Changing another administrator's access: never your own, and Super Admins only by one. */
export function assertCanActOn(
  actor: TeamActor,
  target: { readonly id: string; readonly roles: readonly string[] },
): void {
  if (target.id === actor.id) throw notYourself();
  if (isSuperAdmin(target.roles) && !isSuperAdmin(actor.roles)) throw superAdminOnly();
}

/**
 * Editing or deleting a role: built-in roles are read-only and nobody edits a role they
 * hold. When editing, only the permissions being added must be held by the actor.
 */
export function assertCanEditRole(
  actor: TeamActor,
  role: RoleFacts,
  nextPermissions: readonly string[] = role.permissionKeys,
): void {
  if (role.isSystem) throw systemRole();
  if (actor.roles.includes(role.key)) throw ownRole();
  const added = nextPermissions.filter((key) => !role.permissionKeys.includes(key));
  const missing = notHeld(actor, added);
  if (missing.length > 0) throw permissionNotHeld(missing);
}

/** "Clinical Content Lead" becomes "clinical-content-lead" (at most 48 characters). */
export function roleKeyFrom(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || 'role';
}
