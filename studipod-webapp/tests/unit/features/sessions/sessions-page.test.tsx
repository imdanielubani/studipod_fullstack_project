import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionDetailScreen } from '@/features/sessions/components/session-detail-screen';
import { SessionsPage } from '@/features/sessions/components/sessions-page';
import {
  longWeekday,
  parseSessionsTab,
  type SessionsTab,
} from '@/features/sessions/lib/session-model';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { seedSampleSessions } from '../../../support/fixtures/sessions';

type Toast = { title: string; description: string };
const notifySuccess = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    info: (content: unknown) => notifyInfo(content),
    dismiss: vi.fn(),
  },
}));

// The screens here read the seeded Sessions store; loading it from the API is
// sessions-live.test.tsx's job.
vi.mock('@/features/sessions/components/sessions-sync', () => ({ SessionsSync: () => null }));

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/sessions',
}));

declare global {
  var __mediaMatches: boolean | undefined;
}

// The app always has a query client; here it never fetches (the store is seeded).
const withClient = (node: React.ReactNode) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}
  >
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {node}
    </NextIntlClientProvider>
  </QueryClientProvider>
);

function renderPage(tab: SessionsTab = 'upcoming') {
  return render(withClient(<SessionsPage initialTab={tab} />));
}

const lastToast = (mock = notifySuccess) => mock.mock.calls.at(-1)?.[0] as Toast;

/** Opens a card's ⋯ menu (desktop) and picks an action. */
function chooseAction(title: string, action: string) {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${title}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
}

const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);

beforeEach(() => {
  // The sample is written for Thursday 26 November at 16:45; Sessions follows the device clock.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(SAMPLE_NOW);
  useSessionsStore.getState().reset();
  seedSampleSessions();
  notifySuccess.mockClear();
  notifyInfo.mockClear();
  push.mockClear();
  replace.mockClear();
  globalThis.__mediaMatches = undefined;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('session helpers', () => {
  it('reads the tab from the address, falling back to Upcoming', () => {
    expect(parseSessionsTab('history')).toBe('history');
    expect(parseSessionsTab(['requests'])).toBe('requests');
    expect(parseSessionsTab('nope')).toBe('upcoming');
  });

  it('spells out weekdays', () => {
    expect(longWeekday('Tue')).toBe('Tuesday');
  });
});

describe('Sessions: Upcoming', () => {
  it('groups sessions by Today, This week and Next week with tab counts', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Sessions' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Upcoming/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tab', { name: /Requests/ }).textContent).toContain('2');
    for (const group of ['Today', 'This week', 'Next week']) {
      expect(screen.getByRole('heading', { name: group })).toBeTruthy();
    }
  });

  it('says when today’s session time has passed instead of offering Join', () => {
    vi.setSystemTime(new Date(2026, 10, 26, 20, 30));
    renderPage();
    const panel = screen.getByRole('complementary', { name: 'Session details' });
    expect(
      within(panel)
        .getByRole('button', { name: /The session time has passed/ })
        .matches(':disabled'),
    ).toBe(true);
  });

  it('uses full names and no long dashes', () => {
    const { container } = renderPage();
    expect(container.textContent).toContain('with Sarah Kelly · Final FRCA');
    expect(container.textContent).toContain('Private, only invited people');
    expect(container.textContent).not.toMatch(/—|Sarah K\./);
  });

  it('shows the first session in the details panel and switches on click', () => {
    renderPage();
    const panel = screen.getByRole('complementary', { name: 'Session details' });
    expect(within(panel).getByRole('heading', { name: 'Pharmacology practice' })).toBeTruthy();
    expect(
      within(panel)
        .getByRole('button', { name: /Join · opens at 6:50 PM/ })
        .matches(':disabled'),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Exam practice/, pressed: false }));
    expect(within(panel).getByRole('heading', { name: 'Exam practice' })).toBeTruthy();
    expect(within(panel).getByText('Proposed by Chidi Okafor')).toBeTruthy();
  });

  it('adds a session to the calendar with the design toast', () => {
    renderPage();
    chooseAction('Exam practice', 'Add to calendar');
    expect(lastToast()).toMatchObject({ title: 'Added to your calendar' });
    expect(lastToast().description).toContain('Exam practice with Chidi Okafor · Tue 1 Dec');
    expect(useSessionsStore.getState().inCalendar).toContain('exam-practice');
  });

  it('cancels a session after confirming, and it leaves the list', () => {
    renderPage();
    chooseAction('Exam practice', 'Cancel session');
    const dialog = screen.getByRole('alertdialog', {
      name: 'Cancel Exam practice with Chidi Okafor?',
    });
    expect(
      within(dialog).getByRole('radio', { name: 'Something came up' }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Feeling unwell' }));
    expect(
      within(dialog).getByRole('radio', { name: 'Feeling unwell' }).getAttribute('aria-checked'),
    ).toBe('true');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
    expect(lastToast().title).toBe('Session cancelled');
    expect(screen.queryByRole('heading', { name: 'Next week' })).toBeNull();
    expect(screen.getByRole('tab', { name: /Upcoming/ }).textContent).toContain('2');
    expect(useSessionsStore.getState().history[0]).toMatchObject({ outcome: 'cancelled' });
  });

  it('keeps the session when the candidate changes their mind', () => {
    renderPage();
    chooseAction('Exam practice', 'Cancel session');
    fireEvent.click(screen.getByRole('button', { name: 'Keep session' }));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Next week' })).toBeTruthy();
  });

  it('suggests a new time, which marks the session as rescheduled', () => {
    renderPage();
    chooseAction('Exam practice', 'Reschedule');
    const dialog = screen.getByRole('dialog', { name: 'Suggest a new time' });
    expect(within(dialog).getByText(/Tuesday stays booked until Chidi accepts/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Sat 5 Dec · 10:00 AM' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send new time' }));

    expect(lastToast()).toMatchObject({ title: 'New time sent' });
    expect(lastToast().description).toBe(
      'Chidi Okafor can accept Sat 5 Dec, 10:00 AM. Tuesday stays booked until then.',
    );
    expect(screen.getByText('Rescheduled · waiting for Chidi')).toBeTruthy();
  });

  it('goes from Cancel to Reschedule instead', () => {
    renderPage();
    chooseAction('Exam practice', 'Cancel session');
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule instead' }));
    expect(screen.getByRole('dialog', { name: 'Suggest a new time' })).toBeTruthy();
  });

  it('keeps the tab in the address', () => {
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: /History/ }));
    expect(replace).toHaveBeenCalledWith('/sessions?tab=history', { scroll: false });
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' });
    expect(screen.getByRole('tab', { name: /Upcoming/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});

describe('Sessions: phones', () => {
  it('opens a session as its own page and shows short labels', () => {
    globalThis.__mediaMatches = false;
    renderPage();
    expect(screen.queryByRole('complementary')).toBeNull();
    const card = screen.getByRole('link', { name: /Physics & clinical measurement/ });
    expect(card.getAttribute('href')).toBe('/sessions/physics-clinical-measurement');
    expect(within(card).getByText('Waiting for Rahul')).toBeTruthy();
    expect(within(card).getByText('Expires Wed 2 Dec')).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: 'New session' })
        .every((link) => link.getAttribute('href') === '/sessions/new'),
    ).toBe(true);
  });
});

describe('Sessions: the details page', () => {
  function renderDetail(id: string) {
    return render(withClient(<SessionDetailScreen sessionId={id} />));
  }

  it('shows the session with a way back to Sessions', () => {
    renderDetail('pharmacology-practice');
    expect(screen.getByRole('heading', { name: 'Pharmacology practice' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sessions' }).getAttribute('href')).toBe('/sessions');
    // The sample chat ids are gone: Message opens Messages, where the chat is found.
    expect(screen.getByRole('link', { name: 'Message Sarah Kelly' }).getAttribute('href')).toBe(
      '/messages',
    );
  });

  it('returns to the list after cancelling', () => {
    renderDetail('pharmacology-practice');
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel session' }));
    expect(push).toHaveBeenCalledWith('/sessions');
  });

  it('explains when a session is no longer there', () => {
    renderDetail('gone');
    expect(screen.getByRole('heading', { name: 'This session isn’t here any more' })).toBeTruthy();
  });
});

describe('Sessions: previews and states', () => {
  it('loads, errors and recovers', () => {
    // The API couldn't be reached: Try again asks for the sessions again.
    const retry = vi.fn(() => useSessionsStore.getState().setStatus('loading'));
    useSessionsStore.getState().connect(null, retry);
    useSessionsStore.getState().setStatus('error');
    renderPage();
    expect(screen.getByText('We couldn’t load your sessions')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status', { name: 'Loading your sessions' })).toBeTruthy();
    act(() => useSessionsStore.getState().setStatus('ready'));
    expect(screen.getByRole('tab', { name: /Upcoming/ })).toBeTruthy();
  });

  it('shows the empty state with both ways to start', () => {
    useSessionsStore.getState().reset();
    useSessionsStore.getState().setStatus('ready');
    renderPage();
    expect(screen.getByRole('heading', { name: 'No sessions booked yet' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'New session' }).length).toBeGreaterThan(0);
  });
});
