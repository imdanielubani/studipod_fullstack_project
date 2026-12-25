import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';
import type * as RolesApiModule from '@/features/role-management/api';
import type {
  RoleListQuery,
  RolePage,
  RoleRow,
  RolesApi,
} from '@/features/role-management/api/contract';

import type * as AdministratorsApiModule from '../../api';
import type {
  AdministratorListQuery,
  AdministratorPage,
  AdministratorsApi,
} from '../../api/contract';
import { AdministratorsPage } from './administrators-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/administrators',
}));

const PAGE_SIZE = 20;
const ROLE_COUNT = 45;

const roleRow = (n: number): RoleRow => ({
  id: `role-${n}`,
  key: `role-${n}`,
  name: `Role ${String(n).padStart(2, '0')}`,
  description: null,
  isSystem: false,
  memberCount: n % 3,
  permissionCount: 1,
  sensitivePermissionCount: 0,
  updatedAt: '2026-12-01T10:00:00.000Z',
  isYours: false,
});

const ALL_ROLES = Array.from({ length: ROLE_COUNT }, (_, i) => roleRow(i + 1));

let failRoles = false;

/** Server-like paging and name search, 20 a page. */
const listRoles = vi.fn(async ({ search, page }: RoleListQuery): Promise<RolePage> => {
  if (failRoles) throw new Error('offline');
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

const listAdministrators = vi.fn(
  async (query: AdministratorListQuery): Promise<AdministratorPage> => ({
    items: [],
    total: 0,
    page: query.page,
    pageSize: PAGE_SIZE,
    counts: { all: 0, active: 0, invited: 0, suspended: 0, noRole: 0 },
  }),
);

vi.mock('@/features/role-management/api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApiModule>()),
  loadRolesApi: () => Promise.resolve({ listRoles } as unknown as RolesApi),
}));
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof AdministratorsApiModule>()),
  loadAdministratorsApi: () =>
    Promise.resolve({ listAdministrators } as unknown as AdministratorsApi),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdministratorsPage />
    </QueryClientProvider>,
  );
}

async function openFilter(current = 'All roles') {
  fireEvent.click(await screen.findByRole('button', { name: `Role: ${current}` }));
  return screen.findByRole('menu', { name: 'Role' });
}

const lastRoleId = () => listAdministrators.mock.lastCall?.[0].roleId;

beforeEach(() => {
  failRoles = false;
  listRoles.mockClear();
  listAdministrators.mockClear();
  signInWith(['admins.view']);
});

describe('Administrators role filter', () => {
  it('loads roles only when opened, then filters by a role from page 2', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Role: All roles' });
    expect(listRoles).not.toHaveBeenCalled();

    const menu = await openFilter();
    await within(menu).findByRole('menuitemradio', { name: 'Role 01 · 1' });
    // "All roles" plus the first page.
    expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(PAGE_SIZE + 1);
    expect(within(menu).getByRole('menuitemradio', { name: 'All roles' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Load more roles' }));
    const fromPageTwo = await within(menu).findByRole('menuitemradio', { name: 'Role 27 · 0' });
    expect(listRoles).toHaveBeenLastCalledWith({ search: '', page: 2 });
    // Focus moves to the first role of the new page.
    expect(within(menu).getByRole('menuitemradio', { name: 'Role 21 · 0' })).toHaveFocus();

    fireEvent.click(fromPageTwo);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Role: Role 27' })).toBeInTheDocument();
    await waitFor(() => expect(lastRoleId()).toBe('role-27'));
    expect(await screen.findByText('Nobody here has the Role 27 role')).toBeVisible();
  });

  it('loads every page, then stops offering more', async () => {
    renderPage();
    const menu = await openFilter();
    await within(menu).findByRole('menuitemradio', { name: 'Role 01 · 1' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Load more roles' }));
    await within(menu).findByRole('menuitemradio', { name: 'Role 40 · 1' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Load more roles' }));
    await within(menu).findByRole('menuitemradio', { name: 'Role 45 · 0' });
    expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(ROLE_COUNT + 1);
    expect(within(menu).queryByRole('menuitem', { name: 'Load more roles' })).toBeNull();
  });

  it('searches on the server and keeps the chosen role on the button', async () => {
    renderPage();
    let menu = await openFilter();
    await within(menu).findByRole('menuitemradio', { name: 'Role 01 · 1' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Load more roles' }));
    fireEvent.click(await within(menu).findByRole('menuitemradio', { name: 'Role 27 · 0' }));

    menu = await openFilter('Role 27');
    fireEvent.change(within(menu).getByRole('searchbox', { name: 'Search roles' }), {
      target: { value: 'Role 4' },
    });
    await waitFor(() => expect(listRoles).toHaveBeenLastCalledWith({ search: 'Role 4', page: 1 }));
    await waitFor(() => expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(7));
    expect(within(menu).getByRole('menuitemradio', { name: 'Role 45 · 0' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Load more roles' })).toBeNull();
    // The chosen role isn't in these results; the button still names it.
    expect(screen.getByRole('button', { name: 'Role: Role 27' })).toBeInTheDocument();

    fireEvent.change(within(menu).getByRole('searchbox', { name: 'Search roles' }), {
      target: { value: 'Nobody' },
    });
    expect(await within(menu).findByText('No roles match “Nobody”.')).toBeVisible();
  });

  it('clears the filter with All roles and refetches the whole list', async () => {
    renderPage();
    let menu = await openFilter();
    fireEvent.click(await within(menu).findByRole('menuitemradio', { name: 'Role 03 · 0' }));
    await waitFor(() => expect(lastRoleId()).toBe('role-3'));

    menu = await openFilter('Role 03');
    expect(within(menu).getByRole('menuitemradio', { name: 'All roles' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'All roles' }));
    expect(screen.getByRole('button', { name: 'Role: All roles' })).toBeInTheDocument();
    await waitFor(() => expect(lastRoleId()).toBeNull());
  });

  it('moves through the roles with the arrow keys', async () => {
    renderPage();
    const menu = await openFilter();
    await within(menu).findByRole('menuitemradio', { name: 'Role 01 · 1' });
    const searchBox = within(menu).getByRole('searchbox', { name: 'Search roles' });
    await waitFor(() => expect(searchBox).toHaveFocus());
    fireEvent.keyDown(searchBox, { key: 'ArrowDown' });
    expect(within(menu).getByRole('menuitemradio', { name: 'All roles' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(within(menu).getByRole('menuitemradio', { name: 'Role 01 · 1' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(within(menu).getByRole('menuitem', { name: 'Load more roles' })).toHaveFocus();
  });

  it('offers Try again when the roles fail to load', async () => {
    failRoles = true;
    renderPage();
    const menu = await openFilter();
    expect(await within(menu).findByText('We couldn’t load the roles.')).toBeVisible();

    failRoles = false;
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Try again' }));
    expect(await within(menu).findByRole('menuitemradio', { name: 'Role 01 · 1' })).toBeVisible();
    expect(screen.getByRole('menu', { name: 'Role' })).toBeInTheDocument();
  });
});
