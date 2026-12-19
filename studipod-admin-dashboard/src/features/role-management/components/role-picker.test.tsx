import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as RolesApiModule from '../api';
import type { RoleListQuery, RolePage, RoleRow, RolesApi } from '../api/contract';
import { nextRolePage } from '../api/queries';
import { RolePicker } from './role-picker';

const PAGE_SIZE = 20;
const ROLE_COUNT = 45;

const roleRow = (n: number): RoleRow => ({
  id: `role-${n}`,
  key: `role-${n}`,
  name: `Role ${String(n).padStart(2, '0')}`,
  description: null,
  isSystem: false,
  memberCount: 0,
  permissionCount: 1,
  sensitivePermissionCount: 0,
  updatedAt: '2026-12-01T10:00:00.000Z',
  isYours: false,
});

const ALL_ROLES = Array.from({ length: ROLE_COUNT }, (_, i) => roleRow(i + 1));

/** Server-like paging and name search, 20 a page. */
const listRoles = vi.fn(async ({ search, page }: RoleListQuery): Promise<RolePage> => {
  const term = search.trim().toLowerCase();
  const found = ALL_ROLES.filter((role) => !term || role.name.toLowerCase().includes(term));
  const start = (page - 1) * PAGE_SIZE;
  return {
    items: found.slice(start, start + PAGE_SIZE),
    total: found.length,
    page,
    pageSize: PAGE_SIZE,
  };
});

vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApiModule>()),
  loadRolesApi: () => Promise.resolve({ listRoles } as unknown as RolesApi),
}));

const chosen = vi.fn();

function Harness({ excludeIds }: { excludeIds?: string[] }) {
  const [value, setValue] = useState('');
  return (
    <RolePicker
      label="Role"
      value={value}
      excludeIds={excludeIds}
      currentRoleId="role-2"
      onChange={(role) => {
        chosen(role);
        setValue(role.id);
      }}
    />
  );
}

function renderPicker(excludeIds?: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Harness excludeIds={excludeIds} />
    </QueryClientProvider>,
  );
}

async function openList() {
  fireEvent.click(screen.getByRole('button', { name: /^Role/ }));
  const list = await screen.findByRole('listbox', { name: 'Role' });
  await within(list).findByRole('option', { name: 'Role 01' });
  return list;
}

beforeEach(() => {
  listRoles.mockClear();
  chosen.mockReset();
});

describe('RolePicker', () => {
  it('shows the first page, then loads the next one and picks a role from it', async () => {
    renderPicker();
    const list = await openList();
    expect(within(list).getAllByRole('option')).toHaveLength(PAGE_SIZE);
    expect(within(list).getByRole('option', { name: 'Role 02 (current)' })).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: 'Role 21' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Load more roles' }));
    const fromPageTwo = await within(list).findByRole('option', { name: 'Role 27' });
    expect(listRoles).toHaveBeenLastCalledWith({ search: '', page: 2 });
    expect(within(list).getAllByRole('option')).toHaveLength(40);

    fireEvent.click(fromPageTwo);
    expect(chosen).toHaveBeenCalledWith(expect.objectContaining({ id: 'role-27' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Role Role 27' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('stops offering more once every role is loaded', async () => {
    renderPicker();
    const list = await openList();
    fireEvent.click(screen.getByRole('button', { name: 'Load more roles' }));
    await within(list).findByRole('option', { name: 'Role 40' });
    fireEvent.click(screen.getByRole('button', { name: 'Load more roles' }));
    await within(list).findByRole('option', { name: 'Role 45' });
    expect(within(list).getAllByRole('option')).toHaveLength(ROLE_COUNT);
    expect(screen.queryByRole('button', { name: 'Load more roles' })).toBeNull();
  });

  it('searches on the server after typing stops', async () => {
    renderPicker();
    const list = await openList();
    fireEvent.change(screen.getByLabelText('Search role'), { target: { value: 'Role 4' } });

    await waitFor(() => expect(listRoles).toHaveBeenLastCalledWith({ search: 'Role 4', page: 1 }));
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(6));
    expect(within(list).getByRole('option', { name: 'Role 45' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more roles' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Search role'), { target: { value: 'Nobody' } });
    expect(await screen.findByText('No roles match “Nobody”.')).toBeVisible();
  });

  it('leaves out excluded roles and closes on Escape', async () => {
    renderPicker(['role-1']);
    fireEvent.click(screen.getByRole('button', { name: /^Role/ }));
    const list = await screen.findByRole('listbox', { name: 'Role' });
    await within(list).findByRole('option', { name: 'Role 03' });
    expect(within(list).queryByRole('option', { name: 'Role 01' })).toBeNull();

    fireEvent.keyDown(screen.getByLabelText('Search role'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(chosen).not.toHaveBeenCalled();
  });

  it('moves between options with the arrow keys', async () => {
    renderPicker();
    const list = await openList();
    fireEvent.keyDown(screen.getByLabelText('Search role'), { key: 'ArrowDown' });
    expect(within(list).getByRole('option', { name: 'Role 01' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(within(list).getByRole('option', { name: 'Role 02 (current)' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(within(list).getByRole('option', { name: 'Role 20' })).toHaveFocus();
  });
});

describe('nextRolePage', () => {
  it('asks for the next page only while roles remain', () => {
    expect(nextRolePage({ items: [], total: 45, page: 1, pageSize: 20 })).toBe(2);
    expect(nextRolePage({ items: [], total: 45, page: 3, pageSize: 20 })).toBeUndefined();
    expect(nextRolePage({ items: [], total: 40, page: 2, pageSize: 20 })).toBeUndefined();
  });
});
