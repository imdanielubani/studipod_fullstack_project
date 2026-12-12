import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_BOOKING_RULES,
  type ApiSession,
  type SessionsOverview,
} from '@/features/sessions/api';
import { HistoryView } from '@/features/sessions/components/history/history-view';
import { WeeklyAllowance } from '@/features/sessions/components/new-session/weekly-allowance';
import { useSessionsProblemToast } from '@/features/sessions/components/sessions-sync';
import { lateCancellation } from '@/features/sessions/lib/session-dates';
import { useSessionsStore, type RemoteChange } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

import { apiSession, NOW, SARAH } from './session-fixtures';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

function Intl({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
      {children}
    </NextIntlClientProvider>
  );
}

const renderWith = (ui: ReactElement) => render(<Intl>{ui}</Intl>);

const PAST = {
  phase: 'past' as const,
  startsAt: '2026-12-10T19:00:00.000Z',
  endsAt: '2026-12-10T20:00:00.000Z',
};

function overview(parts: Partial<SessionsOverview> = {}): SessionsOverview {
  return {
    upcoming: [
      apiSession({ startsAt: '2026-12-14T19:00:00.000Z', endsAt: '2026-12-14T20:00:00.000Z' }),
    ],
    incoming: [],
    sent: [],
    history: [apiSession({ id: 'h-no-show', status: 'noShow', ...PAST })],
    settings: { ...DEFAULT_BOOKING_RULES, requestExpiryDays: 5, lateCancellationHours: 6 },
    weekly: { used: 3, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
    ...parts,
  };
}

let sent: RemoteChange[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  useSessionsStore.getState().reset();
  sent = [];
  useSessionsStore.getState().connect((change) => sent.push(change), vi.fn());
  notifySuccess.mockClear();
  notifyError.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  useSessionsStore.getState().reset();
});

describe('sessions store with the API', () => {
  it('takes the sessions, people and booking rules from GET /sessions', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    const state = useSessionsStore.getState();
    expect(state.status).toBe('ready');
    expect(state.rules.requestExpiryDays).toBe(5);
    expect(state.weekly).toMatchObject({ used: 3, limit: 10 });
    expect(state.upcoming[0]).toMatchObject({ partnerId: 'p-sarah', date: 'Mon 14 Dec' });
    expect(state.history[0]).toMatchObject({ outcome: 'noShow', by: 'you', canDispute: true });
  });

  it('sends each change after showing it straight away', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    const id = useSessionsStore.getState().upcoming[0]?.id ?? '';
    useSessionsStore.getState().cancelSession(id, { reason: 'unwell', message: 'Sorry' });
    expect(useSessionsStore.getState().upcoming).toHaveLength(0);
    expect(sent).toContainEqual({ kind: 'cancel', id, reason: 'unwell', message: 'Sorry' });
  });

  it('marks a dispute as sent and sends it with the message', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    useSessionsStore.getState().disputeNoShow('h-no-show', 'I was there');
    expect(useSessionsStore.getState().history[0]).toMatchObject({
      dispute: 'open',
      canDispute: false,
    });
    expect(sent).toContainEqual({ kind: 'dispute', id: 'h-no-show', message: 'I was there' });
  });

  it('maps the sessions again when the day changes', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    useSessionsStore.getState().moveTo('2026-12-14');
    expect(useSessionsStore.getState().upcoming[0]).toMatchObject({
      isToday: true,
      group: 'today',
    });
  });
});

describe('late cancellation', () => {
  it('counts from the booking rules before the exact start', () => {
    const live: ApiSession = apiSession({ startsAt: '2026-12-12T15:00:00.000Z' });
    const session = {
      date: 'Sat 12 Dec',
      start: '15:00',
      live: {
        startsAt: live.startsAt,
        endsAt: live.endsAt,
        canMarkNoShowAt: live.canMarkNoShowAt,
        phase: live.phase,
        isInstant: false,
        participantIds: [SARAH.id],
      },
    };
    // Shown on the device's clock, whatever its time zone.
    const clock = (iso: string) => {
      const date = new Date(iso);
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    };
    expect(lateCancellation(session, '2026-12-12', 2, NOW)).toEqual({
      from: clock('2026-12-12T13:00:00.000Z'),
      isLate: false,
    });
    expect(lateCancellation(session, '2026-12-12', 6, NOW)).toEqual({
      from: clock('2026-12-12T09:00:00.000Z'),
      isLate: true,
    });
  });
});

describe('Sessions errors', () => {
  const problem = (code: string, meta: Record<string, unknown>) =>
    new ApiError({ status: 429, code, message: code, requestId: 'req-1', meta });

  it('explains the weekly limit with when it resets', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    const { result } = renderHook(() => useSessionsProblemToast(), { wrapper: Intl });
    act(() => {
      result.current(problem('sessions.weekly_limit', { resetsAt: '2026-12-14T00:00:00.000Z' }));
    });
    expect(notifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'You’ve reached this week’s limit',
        description: 'You can propose 10 sessions a week. You can propose more from Mon 14 Dec.',
      }),
    );
  });

  it('explains a booking restriction with its end date', () => {
    const { result } = renderHook(() => useSessionsProblemToast(), { wrapper: Intl });
    act(() => {
      result.current(problem('sessions.restricted', { until: '2026-12-20T00:00:00.000Z' }));
    });
    expect(notifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Booking is paused on your account',
        description: expect.stringContaining('Sun 20 Dec') as string,
      }),
    );
  });
});

describe('weekly allowance', () => {
  it('shows how many sessions you have proposed this week', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    renderWith(<WeeklyAllowance />);
    expect(screen.getByRole('status').textContent).toBe('3 of 10 sessions proposed this week');
  });

  it('says when you can propose more once it is used up', () => {
    useSessionsStore
      .getState()
      .hydrate(
        overview({ weekly: { used: 10, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' } }),
        '2026-12-12',
      );
    renderWith(<WeeklyAllowance />);
    expect(screen.getByRole('status').textContent).toContain(
      'You can propose more from Mon 14 Dec',
    );
  });

  it('is hidden with the built-in sample', () => {
    renderWith(<WeeklyAllowance />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('History: dispute a no-show', () => {
  it('disputes a no-show marked against you, then shows it was sent', () => {
    useSessionsStore.getState().hydrate(overview(), '2026-12-12');
    renderWith(<HistoryView />);

    const [dispute] = screen.getAllByRole('button', {
      name: 'Dispute the no-show for Pharmacology on Thu 10 Dec',
    });
    fireEvent.click(dispute as HTMLElement);
    const dialog = screen.getByRole('dialog', { name: 'Dispute this no-show?' });
    expect(within(dialog).getByText(/Sarah Kingsley marked you as a no-show/)).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('What happened'), {
      target: { value: '  I joined on time  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send dispute' }));

    expect(sent).toContainEqual({ kind: 'dispute', id: 'h-no-show', message: 'I joined on time' });
    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dispute sent' }));
    expect(screen.queryAllByRole('button', { name: /Dispute the no-show/ })).toHaveLength(0);
    expect(screen.getAllByText('Dispute sent').length).toBeGreaterThan(0);
  });

  it('shows how a dispute ended', () => {
    useSessionsStore.getState().hydrate(
      overview({
        history: [
          apiSession({ id: 'h1', status: 'noShow', dispute: { status: 'reversed' }, ...PAST }),
        ],
      }),
      '2026-12-12',
    );
    renderWith(<HistoryView />);
    expect(screen.getAllByText('Dispute accepted · no-show removed').length).toBeGreaterThan(0);
  });
});
