import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MiniMonth } from '@/features/calendar/components/mini-month';
import { MonthGrid } from '@/features/calendar/components/month-grid';
import { NextSessionCard } from '@/features/dashboard/components/next-session-card';
import { nextSession } from '@/features/dashboard/lib/sample-home';
import { AvailabilityCalendar } from '@/features/matching/components/profile/availability-calendar';
import { DateDivider } from '@/features/messaging/components/thread-items';
import { SessionCard } from '@/features/sessions/components/session-card';
import {
  monthGrid,
  preferredDate,
  startOfWeek,
  weekdaysInOrder,
  weekOf,
  weekRangeLabel,
} from '@/features/calendar/lib/calendar-dates';
import { buildEvents } from '@/features/calendar/lib/calendar-events';
import { SAMPLE_HISTORY } from '@/features/sessions/lib/sample-history';
import { UPCOMING_SESSIONS } from '@/features/sessions/lib/sample-sessions';
import { monthWeeks } from '@/features/onboarding/components/exam-days/exam-days-utils';
import { weekStartOf } from '@/features/availability/lib/study-days';
import {
  DEFAULT_ACCOUNT_PREFERENCES,
  type AccountApi,
  type AccountPreferences,
} from '@/features/settings/api/account';
import { accountPreferencesSchema } from '@/features/settings/api/account/http-account-api';
import { createMockAccountApi } from '@/features/settings/api/account/mock-account-api';
import { ClockFormatBoundary } from '@/features/settings/components/clock-format-boundary';
import { LanguageSettings } from '@/features/settings/components/sections/language-settings';
import { COOKIE_CHOICES_KEY } from '@/features/settings/lib/cookie-choices';
import { LANGUAGE_CACHE_KEY } from '@/features/settings/lib/language-preferences';
import { formatDay } from '@/features/settings/lib/sample-settings';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import { formatClock } from '@/lib/utilities/clock';
import {
  getWeekStart,
  numericDate,
  setDateFormat,
  setWeekStart,
} from '@/lib/utilities/date-preferences';
import { useSessionStore } from '@/stores/session-store';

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

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/language',
  useSearchParams: () => new URLSearchParams(),
}));

// Signed in to the API: Language & region is the account's.
vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => 'http',
}));

/** The account on "the server": kept across renders, like a database. */
let server: AccountPreferences;
let api: AccountApi;
let failSaves = false;
const saves: unknown[] = [];

vi.mock('@/features/settings/api/account', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadAccountApi: () => Promise.resolve(api),
}));

function signIn() {
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      candidate: {
        id: 'c1',
        email: 'amara.okafor@example.com',
        firstName: 'Amara',
        lastName: 'Okafor',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  } as never);
}

/** A fresh app, as after a reload: an empty query cache and the sample's starting settings. */
function renderApp(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ClockFormatBoundary>{children}</ClockFormatBoundary>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function Elsewhere() {
  return (
    <p data-testid="elsewhere">
      {formatClock('19:00')} · {formatDay(new Date(2026, 10, 26), { withYear: true })}
    </p>
  );
}

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;

beforeEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
  server = { ...DEFAULT_ACCOUNT_PREFERENCES };
  failSaves = false;
  saves.length = 0;
  api = {
    ...createMockAccountApi({ latencyMs: 0, popupMs: 0 }),
    preferences: () => Promise.resolve(server),
    updatePreferences: (change) => {
      saves.push(change);
      if (failSaves) return Promise.reject(new Error('offline'));
      server = { ...server, ...change, updatedAt: '2026-12-19T10:00:00.000Z' };
      return Promise.resolve(server);
    },
  };
  notifySuccess.mockClear();
  notifyError.mockClear();
  signIn();
});

afterEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
  useSessionStore.setState({ session: null } as never);
});

describe('Language & region saved to the account', () => {
  it('shows the account’s choices once they load, on every screen', async () => {
    server = { ...server, timeFormat: '24h', dateFormat: 'numeric', weekStart: 'sunday' };
    renderApp(
      <>
        <LanguageSettings />
        <Elsewhere />
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('elsewhere').textContent).toBe('19:00 · 26/11/2026'),
    );
    expect(radio('24-hour (19:00)').checked).toBe(true);
    expect(getWeekStart()).toBe('sunday');
  });

  it('saves a change to the account and keeps it after a reload', async () => {
    const first = renderApp(
      <>
        <LanguageSettings />
        <Elsewhere />
      </>,
    );
    await waitFor(() => expect(radio('12-hour (7:00 PM)').checked).toBe(true));

    fireEvent.click(radio('24-hour (19:00)'));
    expect(screen.getByTestId('elsewhere').textContent).toBe('19:00 · Thu 26 Nov 2026');
    await waitFor(() => expect(saves).toEqual([{ timeFormat: '24h' }]));
    expect(server.timeFormat).toBe('24h');
    expect(notifySuccess).toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();

    // Reload on another device: nothing in this browser, a new cache, the sample's settings.
    first.unmount();
    window.localStorage.clear();
    useSettingsStore.getState().reset();
    renderApp(
      <>
        <LanguageSettings />
        <Elsewhere />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('elsewhere').textContent).toContain('19:00'));
    expect(radio('24-hour (19:00)').checked).toBe(true);
  });

  it('goes back and says so when the change can’t be saved', async () => {
    failSaves = true;
    renderApp(
      <>
        <LanguageSettings />
        <Elsewhere />
      </>,
    );
    await waitFor(() => expect(radio('12-hour (7:00 PM)').checked).toBe(true));
    fireEvent.click(radio('24-hour (19:00)'));
    expect(screen.getByTestId('elsewhere').textContent).toContain('19:00');

    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(notifyError.mock.calls[0]?.[0]).toMatchObject({
      title: 'Couldn’t save your choice',
    });
    await waitFor(() => expect(screen.getByTestId('elsewhere').textContent).toContain('7:00 PM'));
    expect(radio('12-hour (7:00 PM)').checked).toBe(true);
    expect(server.timeFormat).toBe('12h');
  });

  it('applies the account’s choice even when preference cookies are off', async () => {
    window.localStorage.setItem(
      COOKIE_CHOICES_KEY,
      JSON.stringify({ analytics: false, preferences: false }),
    );
    server = { ...server, timeFormat: '24h' };
    renderApp(<Elsewhere />);
    await waitFor(() => expect(screen.getByTestId('elsewhere').textContent).toContain('19:00'));
    // No copy is kept in this browser without consent.
    expect(window.localStorage.getItem(LANGUAGE_CACHE_KEY)).toBeNull();
  });

  it('the account replaces this browser’s copy', async () => {
    window.localStorage.setItem(
      LANGUAGE_CACHE_KEY,
      JSON.stringify({ timeFormat: '24h', dateFormat: 'iso', weekStart: 'saturday' }),
    );
    renderApp(<Elsewhere />);
    await waitFor(() =>
      expect(screen.getByTestId('elsewhere').textContent).toBe('7:00 PM · Thu 26 Nov 2026'),
    );
    expect(JSON.parse(window.localStorage.getItem(LANGUAGE_CACHE_KEY) ?? '{}')).toEqual({
      timeFormat: '12h',
      dateFormat: 'weekday',
      weekStart: 'monday',
    });
  });

  it('reads the API’s answer, refusing values it doesn’t know', () => {
    expect(accountPreferencesSchema.safeParse(DEFAULT_ACCOUNT_PREFERENCES).success).toBe(true);
    expect(
      accountPreferencesSchema.safeParse({ ...DEFAULT_ACCOUNT_PREFERENCES, weekStart: 'friday' })
        .success,
    ).toBe(false);
  });
});

describe('the first day of the week and the date format', () => {
  afterEach(() => setWeekStart('monday'));

  it('starts weeks and month grids on the chosen day', () => {
    // Thursday 26 November 2026.
    expect(startOfWeek('2026-11-26', 'monday')).toBe('2026-11-23');
    expect(startOfWeek('2026-11-26', 'sunday')).toBe('2026-11-22');
    expect(startOfWeek('2026-11-26', 'saturday')).toBe('2026-11-21');
    expect(startOfWeek('2026-11-22', 'sunday')).toBe('2026-11-22');
    expect(weekOf('2026-11-26', 'sunday').at(-1)).toBe('2026-11-28');
    expect(monthGrid('2026-11-26', 'sunday')[0]).toBe('2026-11-01');
    expect(monthGrid('2026-11-26', 'saturday')[0]).toBe('2026-10-31');
    expect(weekdaysInOrder('sunday')).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(weekRangeLabel('2026-11-26', false, 'sunday')).toBe('22 – 28 November 2026');
    expect(weekStartOf('2026-11-26', 'saturday')).toBe('2026-11-21');
    // November 2027 starts on a Monday: with Sunday first, one blank cell leads.
    expect(monthWeeks({ year: 2027, month: 10 }, 'sunday')[0]?.[0]).toBeNull();
    expect(monthWeeks({ year: 2027, month: 10 }, 'sunday')[0]?.[1]).toBe('2027-11-01');
  });

  it('writes full dates in the chosen format', () => {
    const day = new Date(2026, 10, 26);
    expect(numericDate(day, 'numeric')).toBe('26/11/2026');
    expect(numericDate(day, 'iso')).toBe('2026-11-26');
    expect(numericDate(day, 'weekday')).toBeNull();
    expect(formatDay(day, { withYear: true, format: 'iso' })).toBe('2026-11-26');
    // Days without their year follow it too ("26/11"; the iso style always has the year).
    expect(formatDay(day, { format: 'numeric' })).toBe('26/11');
    expect(formatDay(day, { format: 'iso' })).toBe('2026-11-26');
    expect(formatDay(day)).toBe('Thu 26 Nov');
    expect(preferredDate('2027-09-15')).toBe('Wed 15 Sep 2027');
  });

  it('the calendar follows the account’s week start and clock', async () => {
    server = { ...server, weekStart: 'sunday', timeFormat: '24h' };
    const events = buildEvents(UPCOMING_SESSIONS, SAMPLE_HISTORY);
    const booked = events.find((event) => event.status !== 'cancelled' && event.start);
    if (!booked) throw new Error('The sample has no timed session');
    const { container } = renderApp(
      <>
        <MonthGrid
          date={booked.date}
          events={events}
          selectedId={null}
          onSelect={() => undefined}
          onOpenDay={() => undefined}
        />
        <MiniMonth date="2026-11-26" events={[]} isWeekBanded onSelectDate={() => undefined} />
      </>,
    );
    await waitFor(() => expect(getWeekStart()).toBe('sunday'));
    const header = container.querySelector('[aria-hidden].grid-cols-7') as HTMLElement;
    expect([...header.children].map((cell) => cell.textContent)).toEqual([
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ]);
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'S',
      'M',
      'T',
      'W',
      'T',
      'F',
      'S',
    ]);
    // The small month's first cell is Sunday 1 November.
    const firstRow = screen.getAllByRole('row')[1] as HTMLElement;
    expect(within(firstRow).getAllByRole('button')[0]?.textContent).toBe('1');
    // Session times are 24-hour.
    const labels = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(labels.some((label) => label?.includes(formatClock(booked.start, '24h')))).toBe(true);
    expect(labels.join(' ')).not.toMatch(/\d:\d\d (AM|PM)/);
  });
});

/** Friday 27 November 2026, mid-morning: the next booked sample session is Tue 1 Dec. */
const FRIDAY = new Date(2026, 10, 27, 10, 0);

function HomeNext() {
  const next = nextSession(UPCOMING_SESSIONS, FRIDAY, 'default');
  return <NextSessionCard status="session" next={next} onRetry={() => undefined} />;
}

function SessionsList() {
  const session = UPCOMING_SESSIONS.find((entry) => entry.id === 'exam-practice');
  if (!session) throw new Error('The sample has no exam practice session');
  return (
    <ul>
      <SessionCard
        session={session}
        isSelected={false}
        opensInPanel
        isInCalendar={false}
        onSelect={() => undefined}
        onAction={() => undefined}
      />
    </ul>
  );
}

/** Picks a choice in one of Language & region's lists. */
async function choose(field: string, option: string) {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${field}`) }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

describe('every screen follows the date format and week start once changed', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FRIDAY);
  });
  afterEach(() => {
    vi.useRealTimers();
    setWeekStart('monday');
    setDateFormat('weekday');
  });

  it('Home, Sessions, a message day and a date picker', async () => {
    renderApp(
      <>
        <LanguageSettings />
        <HomeNext />
        <SessionsList />
        <DateDivider label="Wednesday 25 Nov" />
        <AvailabilityCalendar days={['2026-12-03']} firstName="Sarah" />
      </>,
    );
    const home = () => screen.getByRole('region', { name: 'Your next session' });
    const weekdayHeaders = () =>
      screen.getAllByRole('columnheader').map((cell) => cell.getAttribute('abbr'));

    // The defaults, exactly as before.
    await waitFor(() => expect(home().textContent).toContain('Tue 1 Dec · 7:00 PM–8:00 PM'));
    expect(screen.getAllByText(/Tue 1 Dec · 7:00 PM–8:00 PM/).length).toBeGreaterThan(1);
    expect(screen.getByRole('separator', { name: 'Wednesday 25 Nov' })).toBeTruthy();
    expect(weekdayHeaders()[0]).toBe('Monday');
    expect(screen.getByText(/Thursday 3 December 2026/)).toBeTruthy();

    await choose('Date format', '26/11/2026');
    await choose('Week starts on', 'Sunday');
    await waitFor(() => expect(saves).toContainEqual({ weekStart: 'sunday' }));

    expect(home().textContent).toContain('01/12 · 7:00 PM–8:00 PM');
    expect(home().textContent).not.toContain('Tue 1 Dec');
    // The session card on Sessions.
    expect(screen.getAllByText(/^01\/12 · 7:00 PM–8:00 PM/).length).toBeGreaterThan(1);
    expect(screen.getByRole('separator', { name: '25/11' })).toBeTruthy();
    // The month picker starts on Sunday and reads its days in the chosen format.
    expect(weekdayHeaders()).toEqual([
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ]);
    expect(screen.getByText(/03\/12\/2026/)).toBeTruthy();

    await choose('Date format', '2026-11-26');
    expect(home().textContent).toContain('2026-12-01 · 7:00 PM–8:00 PM');
    expect(screen.getByRole('separator', { name: '2026-11-25' })).toBeTruthy();
  });
});
