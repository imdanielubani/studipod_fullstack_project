import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from '@/features/app-shell/components/app-shell';
import { MobileTopBar } from '@/features/app-shell/components/mobile-bars';
import { PageError, PageNotFound } from '@/features/app-shell/components/page-states';
import { ShellBanner } from '@/features/app-shell/components/shell-banner';
import { Sidebar } from '@/features/app-shell/components/sidebar';
import { isActivePath, navIdForPath } from '@/features/app-shell/lib/navigation';
import {
  phoneHeaderForPath,
  usePageHeaderStore,
  usePhonePageHeader,
} from '@/features/app-shell/lib/page-header';
import { searchResults, type SearchResult } from '@/features/app-shell/lib/search';
import { initialsOf, useShellData, type ShellData } from '@/features/app-shell/lib/shell-data';
import {
  resetSidebarPreferenceCache,
  setSidebarPreference,
} from '@/features/app-shell/lib/sidebar-preference';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

import { SAMPLE_SHELL_DATA } from '../../../support/fixtures/shell-data';
import { seedSampleSessions } from '../../../support/fixtures/sessions';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';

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
  // What the search's sources answered, out of order.
  const ROWS: readonly SearchResult[] = [
    {
      id: 'a-book',
      section: 'actions',
      label: 'Book a pharmacology session',
      href: '/sessions/new',
    },
    {
      id: 'p-sk',
      section: 'people',
      label: 'Sarah Kelly',
      subtitle: 'Pharmacology',
      href: '/people/sarah',
    },
    { id: 'r-soe', section: 'resources', label: 'Pharmacology SOE bank', href: '/resources' },
    { id: 'g-pharm', section: 'groups', label: 'Pharmacology circle', href: '/groups' },
    {
      id: 'p-mt',
      section: 'people',
      label: 'Maya Thompson',
      subtitle: 'Pharmacology',
      href: '/people/maya',
    },
    {
      id: 'p-ce',
      section: 'people',
      label: 'Chidi Okafor',
      subtitle: 'Physiology',
      href: '/people/chidi',
    },
  ] as SearchResult[];

  it('finds results containing every word, grouped in section order', () => {
    const results = searchResults('pharm', ROWS);
    expect(results.map((result) => result.section)).toEqual([
      'people',
      'people',
      'groups',
      'resources',
      'actions',
    ]);
    expect(searchResults('maya pharm', ROWS).map((result) => result.id)).toEqual(['p-mt']);
    expect(searchResults('zzz', ROWS)).toEqual([]);
    expect(searchResults('  ', ROWS)).toEqual([]);
  });
});

describe('shell data', () => {
  it('counts the session requests waiting for your answer, not a fixed number', () => {
    seedSampleSessions();
    useSessionStore.setState({
      session: {
        accessToken: 'token',
        accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
        candidate: {
          id: 'u-daniel',
          email: 'daniel@example.com',
          firstName: 'Daniel',
          lastName: 'Ubani',
          emailVerified: true,
          onboardingCompleted: true,
          homeIntroSeen: true,
        },
      },
    } as never);
    const initial = useSessionsStore.getState().requests;
    const [first] = initial;
    if (!first) throw new Error('The test store has no requests');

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
    // No usage until the billing API answers: no sample numbers.
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows the plan usage from the billing API, and video as on its way', () => {
    const billing: ShellData['billing'] = {
      planName: 'Free',
      isPaid: false,
      partnerRequests: { used: 1, limit: 5 },
      videoMinutes: { used: null, limit: 60 },
      needsPayment: false,
    };
    renderWithProviders(
      <Sidebar data={{ ...DATA, billing }} isCollapsed={false} onToggle={() => undefined} />,
    );
    expect(
      screen.getByRole('progressbar', { name: 'Partner requests' }).getAttribute('aria-valuenow'),
    ).toBe('1');
    expect(screen.getByText('1 of 5 this week')).toBeTruthy();
    expect(screen.getByText('Video calls are on their way')).toBeTruthy();
    expect(screen.queryByRole('progressbar', { name: 'Video minutes' })).toBeNull();
  });

  it('ends with Account (your profile), which stays current on Settings and Help', () => {
    pathname = '/settings/profile';
    renderWithProviders(<Sidebar data={DATA} isCollapsed={false} onToggle={() => undefined} />);

    const account = screen.getByRole('link', { name: 'Account' });
    expect(account.getAttribute('href')).toBe('/profile');
    expect(account.getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: 'Help & support' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });

  it('shows your profile photo on Account, or your initials without one', () => {
    const photoUrl = 'https://media.example.com/candidates/c1/photo-1.webp';
    const { unmount } = renderWithProviders(
      <Sidebar
        data={{ ...DATA, user: { ...DATA.user!, photoUrl } }}
        isCollapsed={false}
        onToggle={() => undefined}
      />,
    );
    const account = screen.getByRole('link', { name: 'Account' });
    expect(account.querySelector('img')?.getAttribute('src')).toBe(photoUrl);
    unmount();

    renderWithProviders(<Sidebar data={DATA} isCollapsed onToggle={() => undefined} />);
    const onRail = screen.getByRole('link', { name: 'Account' });
    expect(onRail.querySelector('img')).toBeNull();
    expect(onRail.textContent).toContain('DU');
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
      'Account',
      'My exams',
      'Plan & billing',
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

  it('says when a renewal failed, naming the plan, and opens Plan & billing', () => {
    const billing: ShellData['billing'] = {
      planName: 'Plus',
      isPaid: true,
      partnerRequests: { used: 0, limit: null },
      videoMinutes: { used: null, limit: null },
      needsPayment: true,
    };
    renderWithProviders(<ShellBanner data={{ ...DATA, plan: 'plus', billing }} isEmailVerified />);
    expect(
      screen.getByText('Your last payment didn’t go through. Update your card to keep Plus.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update card' }));
    expect(push).toHaveBeenCalledWith('/settings/plan-and-billing');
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
    // MessagesBadgeSync keeps this count from the API.
    useMessagesStore.setState({ unreadTotal: 3 });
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
    expect(within(sheet).getByRole('link', { name: 'Account' }).getAttribute('href')).toBe(
      '/profile',
    );
    expect(within(sheet).getByRole('button', { name: 'Log out' })).toBeTruthy();
  });
});

/** Names the page the way the Feed does: a tab page with its own Search. */
function FeedTabProbe() {
  usePhonePageHeader({
    title: 'Feed',
    backHref: '/home',
    hasTabBar: true,
    isTabPage: true,
    searchHref: '/feed/search',
    searchLabel: 'Search the Feed',
  });
  return <p>Feed</p>;
}

describe('Feed top bar on phones and tablets', () => {
  beforeEach(() => {
    usePageHeaderStore.setState({ header: null });
  });

  it('treats the Feed as a tab page, not a page pushed over one', () => {
    expect(phoneHeaderForPath('/feed')).toBeNull();
    expect(phoneHeaderForPath('/feed/reels')).toEqual({ backHref: '/feed', hasTabBar: false });
  });

  it('shows the app icon, the Feed search, the bell and the avatar on the Feed', () => {
    pathname = '/feed';
    globalThis.__mediaMatches = false;
    renderWithProviders(
      <AppShell>
        <FeedTabProbe />
      </AppShell>,
    );
    expect(screen.getByRole('link', { name: 'StudiPod home' }).getAttribute('href')).toBe('/home');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Search the Feed' }).getAttribute('href')).toBe(
      '/feed/search',
    );
    // The phone bar's bell is a link to Notifications; the tablet bar's opens the panel.
    expect(screen.getByRole('link', { name: /^Notifications/ }).getAttribute('href')).toBe(
      '/notifications',
    );
    expect(screen.getByRole('button', { name: /^Notifications/ })).toBeTruthy();
    // Phone bar (account sheet) and tablet bar (account menu) both carry the avatar.
    const accounts = screen.getAllByRole('button', { name: 'Account menu for Daniel Ubani' });
    expect(accounts).toHaveLength(2);
    expect(accounts.map((button) => button.getAttribute('aria-haspopup'))).toEqual([
      'menu',
      'dialog',
    ]);
    fireEvent.click(accounts[1]!);
    expect(screen.getByRole('dialog', { name: 'Daniel Ubani' })).toBeTruthy();
    expect(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Feed' }),
    ).toBeTruthy();
  });

  it('shows the unread dot and your photo in the phone bar', () => {
    const photoUrl = 'https://media.example.com/candidates/c1/photo-1.webp';
    renderWithProviders(
      <MobileTopBar
        kind="home"
        title="Feed"
        searchHref="/feed/search"
        data={{ ...DATA, hasUnreadNotifications: true, user: { ...DATA.user!, photoUrl } }}
        onOpenAccount={() => undefined}
      />,
    );
    expect(screen.getByRole('link', { name: 'Notifications, new' })).toBeTruthy();
    const account = screen.getByRole('button', { name: 'Account menu for Daniel Ubani' });
    expect(account.querySelector('img')?.getAttribute('src')).toBe(photoUrl);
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
