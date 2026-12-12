import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from '@/features/app-shell/components/app-shell';
import { NotificationsList } from '@/features/app-shell/components/notifications-list';
import { PageError, PageNotFound } from '@/features/app-shell/components/page-states';
import { ShellBanner } from '@/features/app-shell/components/shell-banner';
import { Sidebar } from '@/features/app-shell/components/sidebar';
import { isActivePath, navIdForPath } from '@/features/app-shell/lib/navigation';
import { useNotificationState } from '@/features/app-shell/lib/notification-state';
import { searchResults } from '@/features/app-shell/lib/search';
import {
  initialsOf,
  SAMPLE_SHELL_DATA,
  useShellData,
  type ShellData,
} from '@/features/app-shell/lib/shell-data';
import {
  resetSidebarPreferenceCache,
  setSidebarPreference,
} from '@/features/app-shell/lib/sidebar-preference';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

let pathname = '/home';
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => pathname,
}));

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const DATA: ShellData = {
  ...SAMPLE_SHELL_DATA,
  user: { name: 'Daniel Ubani', email: 'daniel@example.com', initials: 'DU' },
};

beforeEach(() => {
  pathname = '/home';
  push.mockClear();
  window.localStorage.clear();
  resetSidebarPreferenceCache();
  useNotificationState.setState({ readIds: new Set(), answeredIds: new Set() });
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel@example.com',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  });
});

describe('navigation helpers', () => {
  it('matches a link on its own page and the pages below it', () => {
    expect(isActivePath('/settings', '/settings')).toBe(true);
    expect(isActivePath('/settings/data', '/settings')).toBe(true);
    expect(isActivePath('/settings-old', '/settings')).toBe(false);
    expect(navIdForPath('/messages/abc')).toBe('messages');
    expect(navIdForPath('/nowhere')).toBeNull();
  });

  it('builds initials from the first and last name', () => {
    expect(initialsOf('daniel', 'ubani')).toBe('DU');
    expect(initialsOf('Cher', '')).toBe('C');
  });
});

describe('search', () => {
  it('finds results containing every word, grouped in section order', () => {
    const results = searchResults('pharm');
    expect(results.map((result) => result.section)).toEqual([
      'partners',
      'partners',
      'groups',
      'resources',
      'actions',
    ]);
    expect(searchResults('maya pharm').map((result) => result.label)).toEqual([
      'Maya Thompson · Pharmacology',
    ]);
    expect(searchResults('zzz')).toEqual([]);
  });
});

describe('shell data', () => {
  it('counts the session requests waiting for your answer, not a fixed number', () => {
    const initial = useSessionsStore.getState().requests;
    const [first] = initial;
    if (!first) throw new Error('The sample store has no requests');

    useSessionsStore.setState({ requests: [] });
    expect(renderHook(() => useShellData()).result.current.counts.sessionRequests).toBe(0);

    useSessionsStore.setState({
      requests: [first, { ...first, id: 'r2' }, { ...first, id: 'r3' }],
    });
    const { result } = renderHook(() => useShellData());
    expect(result.current.counts.sessionRequests).toBe(3);
    expect(result.current.user?.name).toBe('Daniel Ubani');

    useSessionsStore.setState({ requests: initial });
  });
});

describe('Sidebar', () => {
  it('shows grouped links with counts on the full sidebar and marks the current page', () => {
    pathname = '/messages';
    renderWithProviders(<Sidebar data={DATA} isCollapsed={false} onToggle={() => undefined} />);

    expect(screen.getByText('Main menu')).toBeTruthy();
    expect(screen.getByText('Study')).toBeTruthy();
    const messagesLink = screen.getByRole('link', { name: 'Messages, 3' });
    expect(messagesLink.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Sessions, 2' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Upgrade to Plus' })).toBeTruthy();
    expect(
      screen.getByRole('progressbar', { name: 'Video minutes' }).getAttribute('aria-valuenow'),
    ).toBe('42');
  });

  it('on the rail keeps every link named and swaps the card for the sparkle button', () => {
    const onToggle = vi.fn();
    renderWithProviders(<Sidebar data={DATA} isCollapsed onToggle={onToggle} />);

    expect(screen.queryByText('Main menu')).toBeNull();
    expect(screen.getByRole('link', { name: 'Find partners' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Upgrade to Plus' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('hides the upgrade prompts for Plus members', () => {
    renderWithProviders(
      <Sidebar data={{ ...DATA, plan: 'plus' }} isCollapsed={false} onToggle={() => undefined} />,
    );
    expect(screen.queryByText('Upgrade to Plus')).toBeNull();
  });
});

describe('AppShell', () => {
  it('collapses to the rail and remembers the choice', () => {
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(window.localStorage.getItem('studipod.sidebar')).toBe('collapsed');
    expect(screen.getAllByRole('button', { name: 'Expand sidebar' }).length).toBeGreaterThan(0);
  });

  it('starts on the remembered rail', () => {
    setSidebarPreference('collapsed');
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    expect(screen.queryByRole('button', { name: 'Collapse sidebar' })).toBeNull();
  });

  it('opens the user menu, moves through it with the arrow keys and closes on Escape', () => {
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    const [trigger] = screen.getAllByRole('button', { name: 'Account menu for Daniel Ubani' });
    fireEvent.click(trigger as HTMLElement);
    const menu = screen.getByRole('menu', { name: 'Account' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'My profile',
      'My exams',
      'Subscription & billing',
      'Settings',
      'Help & support',
      'Log out',
    ]);
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[5]);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens search with Ctrl+K', () => {
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByRole('combobox', { name: 'Search StudiPod' });
    fireEvent.change(input, { target: { value: 'availability' } });
    expect(screen.getByRole('option', { name: 'Add availability' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/availability');
  });

  it('shows one banner at a time: offline before verify email', () => {
    useSessionStore.setState((state) => ({
      session: state.session
        ? { ...state.session, candidate: { ...state.session.candidate, emailVerified: false } }
        : null,
    }));
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    expect(screen.queryByText(/Verify your email/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.getByText(/Verify your email/)).toBeTruthy();
    onLine.mockRestore();
  });

  it('lets a decision notice go first: verify email waits, offline does not', () => {
    const plus: ShellData = { ...DATA, plan: 'plus' };
    const { unmount } = renderWithProviders(
      <ShellBanner data={plus} isEmailVerified={false} hasAccountNotice />,
    );
    expect(screen.queryByText(/Verify your email/)).toBeNull();
    unmount();

    renderWithProviders(<ShellBanner data={plus} isEmailVerified={false} />);
    expect(screen.getByText(/Verify your email/)).toBeTruthy();

    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderWithProviders(<ShellBanner data={plus} isEmailVerified={false} hasAccountNotice />);
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    onLine.mockRestore();
  });

  it('on phones shows the tab bar and opens the More sheet', () => {
    globalThis.__mediaMatches = false;
    renderWithProviders(
      <AppShell>
        <p>Page</p>
      </AppShell>,
    );
    const tabs = screen.getByRole('navigation', { name: 'Main' });
    expect(within(tabs).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Messages, 3' })).toBeTruthy();
    fireEvent.click(within(tabs).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(within(sheet).getByRole('link', { name: 'Exam directory' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Log out' })).toBeTruthy();
  });
});

describe('NotificationsList', () => {
  it('filters unread and requests, marks everything read and answers requests in place', () => {
    renderWithProviders(
      <NotificationsList
        notifications={SAMPLE_SHELL_DATA.notifications}
        header={({ markAllRead }) => (
          <button type="button" onClick={markAllRead}>
            Mark all as read
          </button>
        )}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(5);

    fireEvent.click(screen.getByRole('tab', { name: 'Requests' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByText('No booking requests waiting for you.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Requests' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Unread · 3' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    expect(screen.getByRole('tab', { name: 'Unread · 0' })).toBeTruthy();
    expect(screen.getByText('No unread notifications.')).toBeTruthy();
  });
});

describe('page states', () => {
  it('error offers Try again, Home and the support reference', () => {
    const onRetry = vi.fn();
    renderWithProviders(<PageError onRetry={onRetry} reference="7F3K-21" />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load this page' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Go to Home' }).getAttribute('href')).toBe('/home');
    expect(screen.getByText(/Error reference: 7F3K-21/)).toBeTruthy();
  });

  it('not found links home and to support', () => {
    renderWithProviders(<PageNotFound />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe(
      '/help',
    );
  });
});
