import { describe, expect, it } from 'vitest';

import type { PermissionGroup } from '../api/contract';
import { groupHeld, groupState, toggleGroup, togglePermission } from './catalogue';

const users: PermissionGroup = {
  key: 'users',
  label: 'Users',
  permissions: [
    { key: 'users.view', description: 'See', sensitive: false },
    { key: 'users.manage', description: 'Manage', sensitive: true },
  ],
};

describe('permission catalogue helpers', () => {
  it('groups the held permissions in catalogue order, unknown ones last', () => {
    expect(groupHeld([users], ['users.manage', 'tickets.reply'])).toEqual([
      { key: 'users', label: 'Users', permissions: [users.permissions[1]] },
      {
        key: 'other',
        label: 'Other',
        permissions: [{ key: 'tickets.reply', description: 'tickets.reply', sensitive: false }],
      },
    ]);
  });

  it('reports a module as all, some or none', () => {
    expect(groupState(users, new Set())).toBe('none');
    expect(groupState(users, new Set(['users.view']))).toBe('some');
    expect(groupState(users, new Set(['users.view', 'users.manage']))).toBe('all');
  });

  it('selects a whole module, then clears it, without changing the original set', () => {
    const start = new Set(['users.view', 'feed.view']);
    const all = toggleGroup(users, start);
    expect([...all].sort()).toEqual(['feed.view', 'users.manage', 'users.view']);
    expect([...toggleGroup(users, all)]).toEqual(['feed.view']);
    expect([...start]).toEqual(['users.view', 'feed.view']);
    expect([...togglePermission('users.view', start)]).toEqual(['feed.view']);
  });
});
