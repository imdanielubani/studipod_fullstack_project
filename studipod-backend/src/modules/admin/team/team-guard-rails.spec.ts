import { TEAM_ERROR_CODES as CODES } from './admin-team.constants';
import {
  assertCanActOn,
  assertCanAssign,
  assertCanEditRole,
  notHeld,
  roleKeyFrom,
  type TeamActor,
} from './team-guard-rails';

const SUPER: TeamActor = {
  id: 'super',
  roles: ['super-admin'],
  permissions: ['admins.manage', 'admins.view', 'billing.view', 'users.view'],
};
const MANAGER: TeamActor = {
  id: 'manager',
  roles: ['team-lead'],
  permissions: ['admins.manage', 'admins.view', 'users.view'],
};

const codeOf = (fn: () => void): string | undefined => {
  try {
    fn();
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
};

describe('team guard rails', () => {
  it('lists permissions the actor lacks', () => {
    expect(notHeld(MANAGER, ['users.view', 'billing.view', 'billing.view'])).toEqual([
      'billing.view',
    ]);
  });

  it('lets only a Super Admin give Super Admin', () => {
    const role = { key: 'super-admin', isSystem: true, permissionKeys: [] };
    expect(codeOf(() => assertCanAssign(MANAGER, role))).toBe(CODES.superAdminOnly);
    expect(codeOf(() => assertCanAssign(SUPER, role))).toBeUndefined();
  });

  it('never gives a role with permissions the actor lacks', () => {
    const role = { key: 'finance', isSystem: false, permissionKeys: ['billing.view'] };
    expect(codeOf(() => assertCanAssign(MANAGER, role))).toBe(CODES.permissionNotHeld);
    expect(codeOf(() => assertCanAssign(SUPER, role))).toBeUndefined();
  });

  it('refuses changes to yourself and to Super Admins by others', () => {
    expect(codeOf(() => assertCanActOn(MANAGER, { id: 'manager', roles: [] }))).toBe(
      CODES.notYourself,
    );
    expect(codeOf(() => assertCanActOn(MANAGER, { id: 'x', roles: ['super-admin'] }))).toBe(
      CODES.superAdminOnly,
    );
    expect(
      codeOf(() => assertCanActOn(SUPER, { id: 'x', roles: ['super-admin'] })),
    ).toBeUndefined();
  });

  it('keeps built-in and own roles read-only and checks only added permissions', () => {
    const own = { key: 'team-lead', isSystem: false, permissionKeys: ['users.view'] };
    expect(codeOf(() => assertCanEditRole(MANAGER, own))).toBe(CODES.ownRole);
    expect(
      codeOf(() =>
        assertCanEditRole(SUPER, { key: 'super-admin', isSystem: true, permissionKeys: [] }),
      ),
    ).toBe(CODES.systemRole);
    const finance = { key: 'finance', isSystem: false, permissionKeys: ['billing.view'] };
    // Removing a permission the manager lacks is fine; adding one isn't.
    expect(codeOf(() => assertCanEditRole(MANAGER, finance, ['users.view']))).toBeUndefined();
    expect(codeOf(() => assertCanEditRole(MANAGER, finance, ['billing.view', 'users.view']))).toBe(
      undefined,
    );
    const empty = { key: 'empty', isSystem: false, permissionKeys: [] };
    expect(codeOf(() => assertCanEditRole(MANAGER, empty, ['billing.view']))).toBe(
      CODES.permissionNotHeld,
    );
  });

  it('makes role keys from names', () => {
    expect(roleKeyFrom('Clinical Content Lead')).toBe('clinical-content-lead');
    expect(roleKeyFrom('  Équipe & Support!! ')).toBe('equipe-support');
    expect(roleKeyFrom('***')).toBe('role');
    expect(roleKeyFrom('a'.repeat(60)).length).toBe(48);
  });
});
