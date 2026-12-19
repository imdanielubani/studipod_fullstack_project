import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PREFERENCE_GROUPS,
  type NotificationPreferences,
  type NotificationsApi,
} from '@/features/notifications/api';
import { NotificationPreferences as PreferencesSection } from '@/features/notifications/components/notification-preferences';
import { nextSessionReminder, reminderDay } from '@/features/notifications/lib/next-reminder';
import type { SessionsApi, SessionsOverview } from '@/features/sessions/api';
import { DEFAULT_BOOKING_RULES } from '@/features/sessions/api';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

import { apiSession, SARAH } from '../sessions/session-fixtures';

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('row=sessionReminders'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/notifications',
}));

const notificationsApi = {
  list: vi.fn<NotificationsApi['list']>(),
  unreadCount: vi.fn<NotificationsApi['unreadCount']>(),
  markRead: vi.fn<NotificationsApi['markRead']>(),
  remove: vi.fn<NotificationsApi['remove']>(),
  clear: vi.fn<NotificationsApi['clear']>(),
  preferences: vi.fn<NotificationsApi['preferences']>(),
  updatePreferences: vi.fn<NotificationsApi['updatePreferences']>(),
  subscribePush: vi.fn<NotificationsApi['subscribePush']>(),
  unsubscribePush: vi.fn<NotificationsApi['unsubscribePush']>(),
  sendTestPush: vi.fn<NotificationsApi['sendTestPush']>(),
} satisfies NotificationsApi;

vi.mock('@/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notificationsSource: () => 'http',
  loadNotificationsApi: () => Promise.resolve(notificationsApi),
}));

const sessions = vi.hoisted(() => ({
  source: 'http' as 'http' | 'sample',
  overview: vi.fn<SessionsApi['overview']>(),
}));
const { overview } = sessions;
vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => sessions.source,
  loadSessionsApi: () => Promise.resolve({ overview: sessions.overview }),
}));

/** The candidate's saved region is in New York, not London. */
vi.mock('@/features/settings/hooks/use-saved-timezone', () => ({
  useSavedTimezone: () => 'America/New_York',
}));

const AMARA = { ...SARAH, id: 'p-amara', fullName: 'Amara Okafor', firstName: 'Amara' };

function preferences(): NotificationPreferences {
  return {
    groups: PREFERENCE_GROUPS.map((group) => ({ group, email: true, push: true, canChange: true })),
    quietHours: null,
    push: { isAvailable: false, publicKey: null },
    reminderTimes: [1440, 60],
    availableReminderTimes: [1440, 60, 10],
    groupDigest: 'daily',
  };
}

function sessionsOverview(upcoming: SessionsOverview['upcoming']): SessionsOverview {
  return {
    upcoming,
    incoming: [],
    sent: [],
    history: [],
    settings: DEFAULT_BOOKING_RULES,
    weekly: { used: 0, limit: 3, resetsAt: '2026-12-21T00:00:00.000Z' },
  };
}

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const renderReminders = async () => {
  globalThis.__mediaMatches = false;
  render(<PreferencesSection preview="default" />, { wrapper: Providers });
  await screen.findByText('Before each confirmed session.');
};

/** Lets the sessions answer reach the screen. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  sessions.source = 'http';
  overview.mockReset();
  notificationsApi.preferences.mockResolvedValue(preferences());
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('next session reminder on phones', () => {
  it('names the real next session, its partner and when the reminder goes out', async () => {
    vi.setSystemTime(new Date('2026-12-17T14:00:00.000Z'));
    overview.mockResolvedValue(
      sessionsOverview([
        apiSession({
          id: 'later',
          title: 'Physiology',
          startsAt: '2026-12-20T19:00:00.000Z',
          participants: [SARAH],
        }),
        apiSession({
          id: 'next',
          title: 'Pharmacology revision',
          startsAt: '2026-12-17T23:00:00.000Z',
          participants: [AMARA],
        }),
      ]),
    );
    await renderReminders();
    // 22:00 UTC, an hour before, is 5:00 PM in New York.
    expect(
      await screen.findByText(
        'Next reminder: today at 5:00 PM for Pharmacology revision with Amara Okafor.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Sarah Kelly/)).toBeNull();
  });

  it('hides the line when there is no upcoming session', async () => {
    vi.setSystemTime(new Date('2026-12-17T14:00:00.000Z'));
    overview.mockResolvedValue(sessionsOverview([]));
    await renderReminders();
    await vi.waitFor(() => expect(overview).toHaveBeenCalled());
    await settle();
    expect(screen.queryByText(/^Next reminder/)).toBeNull();
  });

  it('hides the line while sessions load or if they fail', async () => {
    vi.setSystemTime(new Date('2026-12-17T14:00:00.000Z'));
    overview.mockRejectedValue(new Error('down'));
    await renderReminders();
    await vi.waitFor(() => expect(overview).toHaveBeenCalled());
    await settle();
    expect(screen.queryByText(/^Next reminder/)).toBeNull();
  });

  it('keeps the sample session in sample mode, without asking the server', async () => {
    sessions.source = 'sample';
    vi.setSystemTime(new Date(2026, 11, 17, 9, 0));
    await renderReminders();
    expect(
      screen.getByText(
        'Next reminder: today at 6:00 PM for Pharmacology practice with Sarah Kelly.',
      ),
    ).toBeTruthy();
    expect(overview).not.toHaveBeenCalled();
  });
});

describe('nextSessionReminder', () => {
  const now = new Date('2026-12-17T14:00:00.000Z');

  it('uses the earliest lead time still ahead for the next confirmed session', () => {
    const next = nextSessionReminder(
      [apiSession({ startsAt: '2026-12-18T19:00:00.000Z', participants: [AMARA] })],
      [1440, 60],
      now,
    );
    expect(next?.at.toISOString()).toBe('2026-12-17T19:00:00.000Z');
    expect(next?.partner).toBe('Amara Okafor');
  });

  it('skips sessions already under way, and gives nothing without reminders left', () => {
    const started = apiSession({ startsAt: '2026-12-17T13:30:00.000Z', phase: 'inProgress' });
    const soon = apiSession({ id: 'soon', startsAt: '2026-12-17T14:30:00.000Z' });
    expect(nextSessionReminder([started], [60], now)).toBeNull();
    expect(nextSessionReminder([soon], [60], now)).toBeNull();
    expect(nextSessionReminder([soon], [], now)).toBeNull();
    expect(nextSessionReminder([], [60], now)).toBeNull();
  });

  it('reads the day in the saved time zone', () => {
    const zone = 'America/New_York';
    expect(reminderDay(new Date('2026-12-17T22:00:00.000Z'), now, zone).day).toBe('today');
    expect(reminderDay(new Date('2026-12-18T15:00:00.000Z'), now, zone).day).toBe('tomorrow');
    // 03:00 UTC on the 18th is still the 17th in New York.
    expect(reminderDay(new Date('2026-12-18T03:00:00.000Z'), now, zone).day).toBe('today');
    expect(reminderDay(new Date('2026-12-21T15:00:00.000Z'), now, zone)).toEqual({
      day: 'other',
      date: 'Mon 21 Dec',
    });
  });
});
