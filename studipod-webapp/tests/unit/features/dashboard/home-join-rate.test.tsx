import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HomeDashboard } from '@/features/dashboard/components/home-dashboard';
import { NextSessionCard } from '@/features/dashboard/components/next-session-card';
import { HomeRatePrompt } from '@/features/dashboard/components/rate-session-card';
import {
  dismissRate,
  isRateDismissed,
  rateDismissedKey,
  sessionToRate,
} from '@/features/dashboard/lib/rate-prompt';
import { nextSession, parseHomePreview } from '@/features/dashboard/lib/sample-home';
import { SAMPLE_HISTORY } from '@/features/sessions/lib/sample-history';
import { UPCOMING_SESSIONS, type PastSession } from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';

const joinSessionRoom = vi.fn<(sessionId: string) => Promise<null>>(() => Promise.resolve(null));
vi.mock('@/features/sessions/api/room-api', () => ({
  joinSessionRoom: (sessionId: string) => joinSessionRoom(sessionId),
}));

const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: vi.fn(),
    info: (content: unknown) => notifyInfo(content),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

function wrap(ui: ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const past = (id: string, changes: Partial<PastSession> = {}): PastSession => ({
  id,
  date: 'Mon 23 Nov',
  start: '19:00',
  subject: 'Physiology',
  partnerId: 'rahul',
  minutes: 60,
  outcome: 'completed',
  ...changes,
});

const OPEN = { status: 'open' as const, closesAt: 'Mon 30 Nov', rating: null };

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  useSessionsStore.getState().reset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Join on Your next session', () => {
  it('opens the session and records the room join, as on Sessions', () => {
    const now = new Date(2026, 10, 26, 18, 52);
    const next = nextSession(UPCOMING_SESSIONS, now, 'default');
    expect(next?.timing.join).toBe('open');
    render(wrap(<NextSessionCard status="session" next={next} onRetry={() => undefined} />));
    const join = within(screen.getByRole('region', { name: 'Your next session' })).getByRole(
      'link',
      { name: /Join now/ },
    );
    expect(join.getAttribute('href')).toBe(`/sessions/${next?.session.id}`);
    fireEvent.click(join);
    expect(joinSessionRoom).toHaveBeenCalledWith(next?.session.id);
    expect(notifyInfo).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Video rooms are on their way' }),
    );
  });

  it('records nothing while Join is still locked', () => {
    const next = nextSession(UPCOMING_SESSIONS, new Date(2026, 10, 26, 16, 45), 'default');
    render(wrap(<NextSessionCard status="session" next={next} onRetry={() => undefined} />));
    const join = screen.getByRole('button', { name: /Join/ });
    expect(join).toHaveProperty('disabled', true);
    fireEvent.click(join);
    expect(joinSessionRoom).not.toHaveBeenCalled();
  });
});

describe('the rating prompt rules', () => {
  it('asks about the newest completed session with feedback still open', () => {
    const history = [
      past('cancelled', { outcome: 'cancelled', minutes: null }),
      past('given', { feedback: { status: 'given', closesAt: 'Sun 29 Nov', rating: 4 } }),
      past('open-new', { feedback: OPEN }),
      past('open-old', { feedback: OPEN }),
    ];
    expect(sessionToRate(history)?.id).toBe('open-new');
    expect(sessionToRate([past('closed', { feedback: { ...OPEN, status: 'closed' } })])).toBeNull();
    expect(sessionToRate([])).toBeNull();
  });

  it('moves on to the next most recent open session when the newest is put away', () => {
    const history = [
      past('open-new', { feedback: OPEN }),
      past('given', { feedback: { status: 'given', closesAt: 'Sun 29 Nov', rating: 4 } }),
      past('open-mid', { feedback: OPEN }),
      past('open-old', { feedback: OPEN }),
    ];
    const dismissed = new Set(['open-new']);
    expect(sessionToRate(history, (id) => dismissed.has(id))?.id).toBe('open-mid');
    dismissed.add('open-mid');
    expect(sessionToRate(history, (id) => dismissed.has(id))?.id).toBe('open-old');
    dismissed.add('open-old');
    expect(sessionToRate(history, (id) => dismissed.has(id))).toBeNull();
  });

  it('remembers a dismissal per session on this device', () => {
    expect(isRateDismissed('h1')).toBe(false);
    dismissRate('h1');
    expect(isRateDismissed('h1')).toBe(true);
    expect(window.localStorage.getItem(rateDismissedKey('h1'))).toBe('1');
    expect(isRateDismissed('h2')).toBe(false);
  });

  it('knows the rate preview', () => {
    expect(parseHomePreview('rate')).toBe('rate');
  });
});

describe('the rating prompt on Home', () => {
  it('asks to rate the session with the partner’s full name and links to feedback', () => {
    render(wrap(<HomeRatePrompt mode="live" />));
    const prompt = screen.getByRole('region', {
      name: 'How was your session with Rahul Patel?',
    });
    expect(within(prompt).getByText(/You can rate it until Mon 30 Nov/)).toBeTruthy();
    expect(within(prompt).getByRole('link', { name: 'Rate session' }).getAttribute('href')).toBe(
      '/sessions/h1/feedback',
    );
  });

  it('hides once dismissed, and stays hidden after a reload', () => {
    const { unmount } = render(wrap(<HomeRatePrompt mode="live" />));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Hide the reminder to rate your session with Rahul Patel',
      }),
    );
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
    expect(isRateDismissed('h1')).toBe(true);
    unmount();
    render(wrap(<HomeRatePrompt mode="live" />));
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
  });

  it('asks about the next most recent open session once the newest is put away', () => {
    act(() =>
      useSessionsStore.setState({
        history: [
          past('newest', { feedback: OPEN }),
          past('rated', {
            partnerId: 'sarah',
            feedback: { status: 'given', closesAt: 'Sun 29 Nov', rating: 5 },
          }),
          past('older', { feedback: { ...OPEN, closesAt: 'Sat 28 Nov' }, subject: 'Pharmacology' }),
        ],
      }),
    );
    const { unmount } = render(wrap(<HomeRatePrompt mode="live" />));
    expect(screen.getByRole('link', { name: 'Rate session' }).getAttribute('href')).toBe(
      '/sessions/newest/feedback',
    );
    fireEvent.click(screen.getByRole('button', { name: /Hide the reminder/ }));
    expect(screen.getByRole('link', { name: 'Rate session' }).getAttribute('href')).toBe(
      '/sessions/older/feedback',
    );
    expect(screen.getByText(/You can rate it until Sat 28 Nov/)).toBeTruthy();
    // After a reload the put-away session stays away and the older one is still asked about.
    unmount();
    render(wrap(<HomeRatePrompt mode="live" />));
    expect(screen.getByRole('link', { name: 'Rate session' }).getAttribute('href')).toBe(
      '/sessions/older/feedback',
    );
    fireEvent.click(screen.getByRole('button', { name: /Hide the reminder/ }));
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
  });

  it('goes once the rating is given', () => {
    render(wrap(<HomeRatePrompt mode="live" />));
    expect(screen.getByRole('link', { name: 'Rate session' })).toBeTruthy();
    act(() => useSessionsStore.getState().setFeedback('h1', { status: 'given', rating: 5 }));
    expect(screen.queryByRole('link', { name: 'Rate session' })).toBeNull();
  });

  it('shows nothing without a session to rate', () => {
    act(() => useSessionsStore.setState({ history: [] }));
    render(wrap(<HomeRatePrompt mode="live" />));
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
  });

  it('always shows in the rate preview and saves nothing', () => {
    dismissRate(SAMPLE_HISTORY[0]?.id ?? '');
    useSessionsStore.setState({ history: [] });
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
    render(wrap(<HomeDashboard preview="rate" />));
    expect(
      screen.getByRole('region', { name: 'How was your session with Rahul Patel?' }),
    ).toBeTruthy();
    window.localStorage.clear();
    fireEvent.click(screen.getByRole('button', { name: /Hide the reminder/ }));
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it('is left out of the other previews', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
    render(wrap(<HomeDashboard preview="new" />));
    expect(screen.queryByRole('region', { name: /How was your session/ })).toBeNull();
  });
});
