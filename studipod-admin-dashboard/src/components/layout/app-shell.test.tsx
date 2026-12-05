import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildSearchDestinations, filterDestinations } from './search-command';
import { AppShell, type ShellAdministrator } from './app-shell';
import { PageHeader } from './page-header';
import { useShellStore } from './shell-store';
import { filterNavigation } from '@/config/navigation';

const push = vi.fn();
let pathname = '/users/0193-abc';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push, replace: vi.fn() }),
}));

function mockMatchMedia(widthPx: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: widthPx >= min,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

const administrator: ShellAdministrator = {
  fullName: 'Daniel Ubani',
  email: 'daniel.ubani@studipod.com',
  initials: 'DU',
  photoUrl: null,
  roleLabel: 'Super Admin',
  signInLine: 'Signed in today at 08:14 · Lagos, NG',
  permissions: ['dashboard.view', 'users.view', 'exams.view', 'tickets.view'],
};

function renderShell(onSignOut = vi.fn()) {
  return render(
    <AppShell administrator={administrator} onSignOut={onSignOut}>
      <PageHeader
        title="Chiamaka Eze"
        breadcrumb={[
          { label: 'Users', href: '/users' },
          { label: 'All users', href: '/users' },
          { label: 'Chiamaka Eze' },
        ]}
      />
    </AppShell>,
  );
}

describe('search destinations', () => {
  const destinations = buildSearchDestinations(filterNavigation(['*']));

  it('includes every permitted page and the account pages', () => {
    expect(destinations).toHaveLength(39);
    expect(destinations.at(-1)).toMatchObject({ label: 'Security', context: 'Account' });
  });

  it('matches on page or group and ranks pages that start with the query first', () => {
    expect(filterDestinations(destinations, 'all us').map((item) => item.label)).toEqual([
      'All users',
    ]);
    const billing = filterDestinations(destinations, 'billing').map((item) => item.label);
    expect(billing[0]).toBe('Billing settings');
    expect(billing).toContain('Transactions');
  });
});

describe('AppShell', () => {
  beforeEach(() => {
    pathname = '/users/0193-abc';
    push.mockReset();
    useShellStore.setState({ sidebarMode: 'auto', openGroupKey: null, isMobileNavOpen: false });
    mockMatchMedia(1440);
  });

  it('shows only permitted groups and marks Users current on a user’s profile', () => {
    renderShell();
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;

    // Users has a single page, so it is a plain link with no dropdown.
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/users');
    expect(within(nav).queryByRole('button', { name: 'Users' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Support' })).toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: 'Billing' })).not.toBeInTheDocument();
    expect(within(nav).queryByText('Business')).not.toBeInTheDocument();
  });

  it('keeps one group open at a time', () => {
    renderShell();
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    fireEvent.click(within(nav).getByRole('button', { name: 'Support' }));

    expect(within(nav).getByRole('button', { name: 'Support' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    fireEvent.click(within(nav).getByRole('button', { name: 'Examinations' }));
    expect(within(nav).getByRole('button', { name: 'Support' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('links straight to the Dashboard', () => {
    renderShell();
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(within(nav).queryByRole('button', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(within(nav).queryByText('Community')).not.toBeInTheDocument();
  });

  it('collapses to the icon rail and opens a group flyout from the keyboard', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(useShellStore.getState().sidebarMode).toBe('collapsed');

    const examsButton = screen.getByRole('button', { name: 'Examinations' });
    // detail: 0 is how browsers report a keyboard-activated click.
    fireEvent.click(examsButton, { detail: 0 });
    const flyout = screen.getByRole('group', { name: 'Examinations' });
    expect(within(flyout).getByRole('link', { name: 'Exam catalogue' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Examinations' })).not.toBeInTheDocument();
    expect(examsButton).toHaveFocus();
  });

  it('starts collapsed on tablets in auto mode', () => {
    mockMatchMedia(1024);
    renderShell();
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });

  it('puts search, notifications and the account menu in the page header', () => {
    const onSignOut = vi.fn();
    renderShell(onSignOut);
    // The page header holds the utilities (it is inside <main>, so not a banner landmark).
    const header = screen
      .getByRole('heading', { level: 1, name: 'Chiamaka Eze' })
      .closest('header')!;

    expect(within(header).getByRole('button', { name: /Search/ })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'View notifications' })).toBeInTheDocument();

    fireEvent.click(within(header).getByRole('button', { name: 'Account menu for Daniel Ubani' }));
    const menu = screen.getByRole('menu', { name: 'Account' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    expect(within(menu).getByText('Signed in today at 08:14 · Lagos, NG')).toBeInTheDocument();
    expect(within(menu).queryByText('Help centre')).not.toBeInTheDocument();

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('runs the global keyboard shortcuts', () => {
    renderShell();
    act(() => {
      fireEvent.keyDown(document, { key: 'g' });
      fireEvent.keyDown(document, { key: 'p' });
    });
    expect(push).toHaveBeenCalledWith('/profile');

    act(() => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    expect(screen.getByRole('combobox', { name: 'Search pages' })).toBeInTheDocument();
  });

  it('ignores single-key shortcuts while typing in a field', () => {
    renderShell();
    act(() => {
      fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    });
    const input = screen.getByRole('combobox', { name: 'Search pages' });
    fireEvent.keyDown(input, { key: 'g' });
    fireEvent.keyDown(input, { key: 'p' });
    expect(push).not.toHaveBeenCalled();
  });
});
