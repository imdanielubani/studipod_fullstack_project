import { PERMISSION_CATALOGUE } from './permission-catalogue';
import { permissionGroups } from './permission-groups';

describe('permissionGroups', () => {
  it('puts every catalogue permission in exactly one module, in sidebar order', () => {
    const groups = permissionGroups();
    const keys = groups.flatMap((group) => group.permissions.map((p) => p.key));
    expect(keys.sort()).toEqual(PERMISSION_CATALOGUE.map((p) => p.key).sort());
    expect(groups[0]?.label).toBe('Dashboard');
    const admin = groups.find((group) => group.key === 'admin-security');
    expect(admin?.permissions.map((p) => p.key)).toEqual(
      expect.arrayContaining(['admins.view', 'admins.manage', 'audit.view']),
    );
    expect(admin?.permissions.find((p) => p.key === 'admins.manage')?.sensitive).toBe(true);
  });

  it('shows a new area under its own name', () => {
    const groups = permissionGroups([
      { key: 'users.view', description: 'See users' },
      { key: 'reports_hub.view', description: 'See reports' },
    ]);
    expect(groups.map((group) => group.label)).toEqual(['Users', 'Reports hub']);
  });
});
