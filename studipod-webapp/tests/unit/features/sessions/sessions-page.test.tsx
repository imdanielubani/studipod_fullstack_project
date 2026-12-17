import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SAMPLE_ACCEPT_AFTER_MS } from '@/features/sessions/components/practise-now-dialog';
import { SessionDetailScreen } from '@/features/sessions/components/session-detail-screen';
import { SessionsPage } from '@/features/sessions/components/sessions-page';
import {
  longWeekday,
  parseSessionsPreview,
  parseSessionsTab,
  type SessionsPreview,
  type SessionsTab,
} from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';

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

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/sessions',
}));

declare global {
  var __mediaMatches: boolean | undefined;
}

function renderPage(preview: SessionsPreview = 'default', tab: SessionsTab = 'upcoming') {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <SessionsPage preview={preview} initialTab={tab} />
    </NextIntlClientProvider>,
  );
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
  notifySuccess.mockClear();
  notifyInfo.mockClear();
  push.mockClear();
  replace.mockClear();
  globalThis.__mediaMatches = undefined;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sample session helpers', () => {
  it('reads the tab and preview from the address, falling back to the defaults', () => {
    expect(parseSessionsTab('history')).toBe('history');
    expect(parseSessionsTab(['requests'])).toBe('requests');
    expect(parseSessionsTab('nope')).toBe('upcoming');
    expect(parseSessionsPreview('no-show')).toBe('no-show');
    expect(parseSessionsPreview(undefined)).toBe('default');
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

  it('follows the device’s date: the sample moves onto today, like the Calendar', () => {
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0));
    renderPage();
    const panel = screen.getByRole('complementary', { name: 'Session details' });
    expect(within(panel).getByText(/Today, Sat 12 Dec/)).toBeTruthy();
    const [first] = useSessionsStore.getState().upcoming;
    expect(first).toEqual(
      expect.objectContaining({
        date: 'Sat 12 Dec',
        weekday: 'Sat',
        isToday: true,
        group: 'today',
      }),
    );
    expect(useSessionsStore.getState().freeTimes[0]?.date).toBe('Sat 19 Dec');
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
    return render(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <SessionDetailScreen sessionId={id} />
      </NextIntlClientProvider>,
    );
  }

  it('shows the session with a way back to Sessions', () => {
    renderDetail('pharmacology-practice');
    expect(screen.getByRole('heading', { name: 'Pharmacology practice' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sessions' }).getAttribute('href')).toBe('/sessions');
    expect(screen.getByRole('link', { name: 'Message Sarah Kelly' }).getAttribute('href')).toBe(
      '/messages/sarah',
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
    vi.useFakeTimers();
    vi.setSystemTime(SAMPLE_NOW);
    renderPage('error');
    expect(screen.getByText('We couldn’t load your sessions')).toBeTruthy();
    expect(screen.getByText('Error reference: 8SB4-17')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('status', { name: 'Loading your sessions' })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('tab', { name: /Upcoming/ })).toBeTruthy();
  });

  it('shows the empty state with both ways to start', () => {
    renderPage('empty');
    expect(screen.getByRole('heading', { name: 'No sessions booked yet' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'New session' }).length).toBeGreaterThan(0);
  });

  it('lets the candidate mark a no-show, then offers to rebook', () => {
    renderPage('no-show');
    const banner = screen.getByRole('region', { name: 'Partner hasn’t joined' });
    expect(within(banner).getByText('Sarah Kelly hasn’t joined yet')).toBeTruthy();
    fireEvent.click(within(banner).getByRole('button', { name: 'Mark as no-show' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Mark Sarah Kelly as a no-show?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as no-show' }));

    expect(lastToast().title).toBe('Marked as no-show');
    expect(screen.getByText('Rebook your pharmacology practice?')).toBeTruthy();
    expect(useSessionsStore.getState().history[0]).toMatchObject({ outcome: 'noShow' });
  });
});

describe('Sessions: Practise now', () => {
  it('waits with a countdown, then the partner accepts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(SAMPLE_NOW);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Practise now' }));
    expect(screen.getByText('Waiting for Tom Walker to accept…')).toBeTruthy();
    expect(screen.getByText('Invite expires in 2:00')).toBeTruthy();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByText('Invite expires in 1:57')).toBeTruthy();
    act(() => vi.advanceTimersByTime(SAMPLE_ACCEPT_AFTER_MS));
    expect(screen.getByText('Tom Walker is ready to practise')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Join room' }));
    expect(lastToast(notifyInfo).title).toBe('Video rooms are on their way');
  });

  it('cancels the invite', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Practise now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel invite' }));
    expect(lastToast(notifyInfo)).toEqual(expect.objectContaining({ title: 'Invite cancelled' }));
  });
});
