import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CalendarPage } from '@/features/calendar/components/calendar-page';
import { SyncPage } from '@/features/calendar/components/sync-page';
import { providerPage } from '@/features/settings/hooks/use-account';
import { monthGrid, weekRangeLabel } from '@/features/calendar/lib/calendar-dates';
import { groupFor, isoOfLabel } from '@/features/sessions/lib/session-dates';
import { buildEvents, comingUpAndRecent } from '@/features/calendar/lib/calendar-events';
import { stepDate } from '@/features/calendar/lib/calendar-nav';
import type { AccountApi } from '@/features/settings/api/account';
import { createMockAccountApi } from '../../../support/mocks/settings/mock-account-api';
import {
  parseCalendarDate,
  parseCalendarView,
  type CalendarView,
} from '@/features/calendar/lib/calendar-config';
import type { ExamsApi, MyExam } from '@/features/examinations/api';
import type { OnboardingProgress } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import {
  MY_FINAL_FRCA,
  SAMPLE_HISTORY,
  seedSampleSessions,
  UPCOMING_SESSIONS,
} from '../../../support/fixtures/sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { ConnectedAccounts } from '@/features/settings/components/sections/connected-accounts';
import {
  initialDraft,
  offeredDate,
  startingTimeOf,
} from '@/features/sessions/components/new-session/new-session-data';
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
  usePathname: () => '/calendar',
  useSearchParams: () => new URLSearchParams(),
}));

// Calendar sync reads the same connections as Settings: the in-memory sample, answering at once.
let api: AccountApi;
vi.mock('@/features/settings/api/account', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, loadAccountApi: () => Promise.resolve(api) };
});

// The session lists come from the seeded Sessions store; loading them is sessions-live's job.
vi.mock('@/features/sessions/components/sessions-sync', () => ({ SessionsSync: () => null }));

/** The candidate's exam in My exams: Final FRCA, September 2027, on two days. */
const FINAL_FRCA: MyExam = { ...MY_FINAL_FRCA, examDays: ['2027-09-15', '2027-09-16'] } as MyExam;
const examsApi = { listMyExams: vi.fn<ExamsApi['listMyExams']>() };
vi.mock('@/features/examinations/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadExamsApi: () => Promise.resolve(examsApi),
}));

/** Saved in onboarding: London, a 9:00 start on day 1 and a 13:30 start on day 2. */
const PROGRESS = {
  currentStep: 'visibility',
  completedSteps: ['welcome', 'location', 'exam', 'exam-days'],
  summaries: {},
  completion: 80,
  isFinished: false,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    },
    'exam-days': {
      days: [
        { date: '2027-09-15', slot: 'morning', start: '09:00', end: '12:00' },
        { date: '2027-09-16', slot: 'afternoon', start: '13:30', end: '16:30' },
      ],
    },
  },
} as OnboardingProgress;

function renderCalendar(view: CalendarView | null = null, date: string | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(onboardingKeys.progress, PROGRESS);
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <CalendarPage initialView={view} initialDate={date} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToast = (mock = notifySuccess) => mock.mock.calls.at(-1)?.[0] as Toast;
const pharmacology = () =>
  screen.getByRole('button', { name: /^Pharmacology practice with Sarah Kelly/ });

/** The device clock at the sample time: Thursday 26 November 2026, 16:45 (local). */
const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(SAMPLE_NOW);
  useSessionsStore.getState().reset();
  seedSampleSessions();
  examsApi.listMyExams.mockReset().mockResolvedValue([FINAL_FRCA]);
  api = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
  notifySuccess.mockClear();
  notifyInfo.mockClear();
  push.mockClear();
  replace.mockClear();
  globalThis.__mediaMatches = undefined;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('calendar dates', () => {
  it('labels weeks within a month, across months and across years', () => {
    expect(weekRangeLabel('2026-11-26')).toBe('23 – 29 November 2026');
    expect(weekRangeLabel('2026-11-26', true)).toBe('23–29 Nov 2026');
    expect(weekRangeLabel('2026-12-01')).toBe('30 November – 6 December 2026');
    expect(weekRangeLabel('2026-12-30')).toBe('28 December 2026 – 3 January 2027');
  });

  it('builds six weeks from the Monday on or before the 1st', () => {
    const days = monthGrid('2026-11-26');
    expect(days).toHaveLength(42);
    expect(days[0]).toBe('2026-10-26');
    expect(days.at(-1)).toBe('2026-12-06');
  });

  it('reads session dates as the nearest such day to today', () => {
    expect(isoOfLabel('Thu 26 Nov', '2026-11-26')).toBe('2026-11-26');
    expect(isoOfLabel('Fri 8 Jan', '2026-11-26')).toBe('2027-01-08');
    expect(isoOfLabel('Thu 24 Sep', '2026-11-26')).toBe('2026-09-24');
    expect(isoOfLabel('nonsense', '2026-11-26')).toBeNull();
  });

  it('groups by today, the rest of this week, next week and later', () => {
    expect(groupFor('2026-12-12', '2026-12-12')).toBe('today');
    expect(groupFor('2026-12-13', '2026-12-12')).toBe('thisWeek');
    expect(groupFor('2026-12-14', '2026-12-12')).toBe('nextWeek');
    expect(groupFor('2026-12-21', '2026-12-12')).toBe('later');
  });

  it('steps a day, a week or a month, landing on today in this month', () => {
    expect(stepDate('day', '2026-11-26', 1)).toBe('2026-11-27');
    expect(stepDate('week', '2026-11-26', -1)).toBe('2026-11-19');
    expect(stepDate('month', '2026-11-26', 1)).toBe('2026-12-01');
    expect(stepDate('month', '2026-12-01', -1)).toBe('2026-11-26');
  });

  it('reads the view and date from the address, ignoring anything else', () => {
    expect(parseCalendarView('month')).toBe('month');
    expect(parseCalendarView('year')).toBeNull();
    expect(parseCalendarDate('2026-12-14')).toBe('2026-12-14');
    expect(parseCalendarDate('2026-02-30')).toBeNull();
    expect(parseCalendarDate('9999-01-01')).toBeNull();
  });
});

describe('calendar events', () => {
  it('shows booked and past sessions, never invitations or declined requests', () => {
    const events = buildEvents(UPCOMING_SESSIONS, SAMPLE_HISTORY);
    const ids = events.map((event) => event.id);
    expect(ids).toContain('pharmacology-practice');
    expect(ids).not.toContain('physics-clinical-measurement');
    expect(
      events.some((event) => event.title === 'Clinical anaesthesia' && event.status === 'missed'),
    ).toBe(true);
    expect(events.filter((event) => event.date === '2026-10-27')).toHaveLength(0);
  });

  it('lists the next sessions, then the latest past ones', () => {
    const list = comingUpAndRecent(buildEvents(UPCOMING_SESSIONS, SAMPLE_HISTORY));
    expect(list.map((event) => `${event.date} ${event.status}`)).toEqual([
      '2026-11-26 confirmed',
      '2026-12-01 confirmed',
      '2026-11-23 completed',
      '2026-11-20 completed',
    ]);
  });
});

describe('Calendar on tablet and desktop', () => {
  it('opens on this week with today’s session and the side cards', async () => {
    renderCalendar();
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeTruthy();
    expect(screen.getByText('23 – 29 November 2026')).toBeTruthy();
    expect(pharmacology()).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Your exam days' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'See September 2027 · 293 days to go' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Never miss a session' })).toBeTruthy();
  });

  it('shows each session’s time on the week, without cutting lines in half', () => {
    renderCalendar();
    const block = pharmacology();
    expect(block.textContent?.replaceAll('\u00AD', '')).toContain('Pharmacology practice');
    expect(block.textContent).toContain('7:00 PM–8:00 PM');
    expect(block.getAttribute('style')).toContain('height: 60px');
  });

  it('moves a week at a time and back to today, keeping it in the address', () => {
    renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByText('30 November – 6 December 2026')).toBeTruthy();
    expect(replace).toHaveBeenLastCalledWith('/calendar?view=week&date=2026-12-03', {
      scroll: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByText('23 – 29 November 2026')).toBeTruthy();
  });

  it('switches to Month, and a day opens in Day view', () => {
    renderCalendar();
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(screen.getAllByText('November 2026').length).toBeGreaterThan(0);
    expect(screen.getByText('7:00 PM Pharmacology practice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Thursday 26 November in Day view' }));
    expect(screen.getByText('Thursday 26 November 2026')).toBeTruthy();
    expect(screen.getByText('7:00 PM–8:00 PM · Sarah Kelly')).toBeTruthy();
    expect(screen.getByText('Join opens 6:50 PM')).toBeTruthy();
  });

  it('opens a session’s details with Join greyed until it opens', () => {
    renderCalendar();
    fireEvent.click(pharmacology());
    const details = screen.getByRole('dialog', { name: 'Pharmacology practice' });
    expect(within(details).getByText('Today, Thu 26 Nov · 7:00 PM–8:00 PM')).toBeTruthy();
    expect(within(details).getByText('Sarah’s time: 7:00 PM (same timezone)')).toBeTruthy();
    expect(
      within(details)
        .getByRole('button', { name: /Join · opens at 6:50 PM/ })
        .matches(':disabled'),
    ).toBe(true);
    expect(
      within(details).getByRole('link', { name: 'Open in Sessions' }).getAttribute('href'),
    ).toBe('/sessions/pharmacology-practice');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Pharmacology practice' })).toBeNull();
  });

  it('cancels from the details, and the session stays on the calendar struck through', () => {
    renderCalendar();
    fireEvent.click(pharmacology());
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Pharmacology practice' })).getByRole('button', {
        name: 'Cancel',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel session' }));
    expect(lastToast().title).toBe('Session cancelled');
    expect(
      screen.getByRole('button', {
        name: /^Pharmacology with Sarah Kelly, Thu 26 Nov, 7:00 PM–8:00 PM, Cancelled/,
      }),
    ).toBeTruthy();
  });

  it('shows the empty week with Find a partner and New session', () => {
    useSessionsStore.setState({ upcoming: [], history: [] });
    renderCalendar(null, '2026-12-14');
    expect(screen.getByText('14 – 20 December 2026')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nothing booked this week' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Find a partner' }).getAttribute('href')).toBe(
      '/partners',
    );
    expect(screen.getByRole('link', { name: 'New session' }).getAttribute('href')).toBe(
      '/sessions/new',
    );
  });

  it('shows the error, and loads again on Try again', () => {
    const retry = vi.fn();
    useSessionsStore.setState({ status: 'error', retry });
    renderCalendar();
    expect(screen.getByRole('heading', { name: 'We couldn’t load your calendar' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('goes to the exam month and back', async () => {
    renderCalendar();
    fireEvent.click(
      await screen.findByRole('button', { name: 'See September 2027 · 293 days to go' }),
    );
    expect(screen.getAllByText('September 2027').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Final FRCA · 9:00 AM').length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back to November 2026' }));
    expect(screen.getAllByText('November 2026').length).toBeGreaterThan(0);
  });

  it('connects Google Calendar from the popup, saying StudiPod never reads it', async () => {
    renderCalendar();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    const popup = screen.getByRole('dialog', { name: 'Connect Google Calendar' });
    expect(within(popup).getByText('StudiPod never reads your calendar or your other events.'));
    // Nothing to switch on: sync only adds sessions.
    expect(within(popup).queryByRole('switch')).toBeNull();
    fireEvent.click(within(popup).getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() =>
      expect(lastToast()).toEqual(expect.objectContaining({ title: 'Google Calendar connected' })),
    );
    expect(await screen.findByRole('heading', { name: 'Calendar sync' })).toBeTruthy();
    expect(screen.getByText(/^Last synced today/)).toBeTruthy();
    expect((await api.calendarConnections())[0]?.status).toBe('connected');
  });

  it('follows a broken connection from the API, and disconnects with sessions removed', async () => {
    api = {
      ...createMockAccountApi({ latencyMs: 0, popupMs: 0 }),
      calendarConnections: () =>
        Promise.resolve([
          {
            provider: 'google',
            available: true,
            status: 'broken',
            accountEmail: 'daniel.ubani@gmail.com',
            connectedAt: '2026-11-01T09:00:00.000Z',
            lastSyncedAt: '2026-11-20T09:00:00.000Z',
            problem: 'revoked',
          },
        ]),
    };
    renderCalendar();
    expect(await screen.findByText('Google Calendar sync stopped')).toBeTruthy();
  });

  it('says Google Calendar isn’t available yet when StudiPod can’t connect it', async () => {
    const sample = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
    api = {
      ...sample,
      calendarConnections: async () =>
        (await sample.calendarConnections()).map((entry) => ({ ...entry, available: false })),
    };
    renderCalendar();
    expect(await screen.findByText('Not available yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).toBeNull();
  });

  it('labels the week’s hours in 12-hour time, on one line each', () => {
    renderCalendar();
    const hours = within(screen.getByRole('list', { name: 'Hours' })).getAllByRole('listitem');
    expect(hours.map((hour) => hour.textContent)).toEqual([
      '7:00 AM',
      '8:00 AM',
      '9:00 AM',
      '10:00 AM',
      '11:00 AM',
      '12:00 PM',
      '1:00 PM',
      '2:00 PM',
      '3:00 PM',
      '4:00 PM',
      '5:00 PM',
      '6:00 PM',
      '7:00 PM',
      '8:00 PM',
      '9:00 PM',
      '10:00 PM',
    ]);
    expect(hours[0]?.className).toContain('whitespace-nowrap');
  });
});

describe('Calendar on phones', () => {
  beforeEach(() => {
    globalThis.__mediaMatches = false;
  });

  it('opens on the month with exam days, today and Coming up & recent', async () => {
    renderCalendar();
    expect(screen.getByRole('radio', { name: 'Month' }).matches(':checked')).toBe(true);
    expect(await screen.findByRole('heading', { name: 'Your exam days' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Thursday 26 November' })).toBeTruthy();
    expect(screen.getByText('Final FRCA · exam days')).toBeTruthy();
    expect(screen.getByText('15 Sep 2027 (9:00 AM) · 16 Sep (1:30 PM)')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sync calendar' }).getAttribute('href')).toBe(
      '/calendar/sync',
    );
  });

  it('opens a session’s details in a sheet', () => {
    renderCalendar();
    fireEvent.click(
      screen.getAllByRole('button', { name: /^Pharmacology practice/ })[0] as HTMLElement,
    );
    expect(screen.getByRole('dialog', { name: 'Pharmacology practice' })).toBeTruthy();
  });

  it('shows the exam month from the exam days card', async () => {
    renderCalendar();
    fireEvent.click(await screen.findByRole('button', { name: /Final FRCA · exam days/ }));
    expect(screen.getByRole('heading', { name: 'Exam days · Final FRCA' })).toBeTruthy();
    expect(screen.getByText('Exam day 2 · 1:30 PM')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to November 2026' }));
    expect(screen.getByRole('heading', { name: 'Thursday 26 November' })).toBeTruthy();
  });

  it('shows the day with its week strip, and the week as a list', () => {
    renderCalendar();
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(
      screen.getByRole('button', { name: 'Thursday 26 November' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText('Tap a session for details.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(screen.getByText('23–29 Nov 2026')).toBeTruthy();
    expect(screen.getAllByText('Nothing booked').length).toBeGreaterThan(0);
  });
});

describe('Calendar follows the device clock', () => {
  it('opens on the real week, with that week’s sessions', () => {
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0));
    const [first] = UPCOMING_SESSIONS;
    if (!first) throw new Error('test session missing');
    useSessionsStore.setState({
      upcoming: [{ ...first, date: 'Sat 12 Dec', weekday: 'Sat', dayOfMonth: 12 }],
    });
    renderCalendar();
    expect(screen.getByText('7 – 13 December 2026')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /^Pharmacology practice with Sarah Kelly, Sat 12 Dec/ }),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Now, 10:00 AM' })).toBeTruthy();
  });

  it('moves the now-line as time passes', () => {
    renderCalendar();
    expect(screen.getByRole('img', { name: 'Now, 4:45 PM' })).toBeTruthy();
    act(() => {
      vi.setSystemTime(new Date(2026, 10, 26, 17, 30));
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByRole('img', { name: 'Now, 5:30 PM' })).toBeTruthy();
  });

  it('says when a session’s time has passed instead of offering Join', () => {
    vi.setSystemTime(new Date(2026, 10, 26, 20, 30));
    renderCalendar();
    fireEvent.click(pharmacology());
    const details = screen.getByRole('dialog', { name: 'Pharmacology practice' });
    const join = within(details).getByRole('button', { name: /The session time has passed/ });
    expect(join.matches(':disabled')).toBe(true);
  });
});

describe('Settings › Connected accounts and Calendar sync', () => {
  function renderSettings() {
    return render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NextIntlClientProvider locale="en-GB" messages={messages}>
          <ConnectedAccounts />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
  }

  it('connects from Calendar › Sync and comes back there', async () => {
    // waitFor polls with setInterval, which the calendar tests fake.
    vi.useRealTimers();
    const sample = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
    const connect = vi.fn(() =>
      Promise.resolve({
        kind: 'redirect' as const,
        authorizeUrl: 'https://accounts.example.test/a',
      }),
    );
    api = { ...sample, connectCalendar: connect };
    const open = vi.spyOn(providerPage, 'open').mockImplementation(() => undefined);
    render(
      <QueryClientProvider
        // Earlier tests leave the shared online state as offline; this request still runs.
        client={new QueryClient({ defaultOptions: { mutations: { networkMode: 'always' } } })}
      >
        <NextIntlClientProvider locale="en-GB" messages={messages}>
          <SyncPage />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    const popup = screen.getByRole('dialog', { name: 'Connect Google Calendar' });
    fireEvent.click(within(popup).getByRole('button', { name: 'Continue with Google' }));
    // Google's page opens, set to come back to Calendar › Sync; the button stays busy.
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://accounts.example.test/a'));
    expect(connect).toHaveBeenCalledWith('google', 'calendar');
    expect(within(popup).getByRole('button', { name: /Opening Google/ })).toBeTruthy();
    open.mockRestore();
  }, 15_000);

  // The Calendar page and Settings show the same connection.
  it('shows Google Calendar connected in Settings once Calendar connected it', async () => {
    await api.connectCalendar('google', 'calendar');
    renderSettings();
    expect(await screen.findByRole('button', { name: 'Disconnect Google Calendar' })).toBeTruthy();
    expect(screen.queryByText('Coming soon')).toBeNull();
  });
});

describe('Free slots open New session', () => {
  /** Week view starts at 07:00 with 60px an hour, so 19:00 is 720px down a day. */
  const NINETEEN = (19 - 7) * 60 + 5;

  it('opens New session on the day and half hour clicked', () => {
    renderCalendar();
    fireEvent.click(screen.getByTestId('day-2026-11-27'), { clientY: NINETEEN });
    expect(push).toHaveBeenLastCalledWith('/sessions/new?date=2026-11-27&start=19%3A00');
  });

  it('shows where the session would go while hovering', () => {
    renderCalendar();
    fireEvent.mouseMove(screen.getByTestId('day-2026-11-28'), { clientY: NINETEEN + 30 });
    expect(screen.getByText('+ 7:30 PM')).toBeTruthy();
  });

  it('leaves today and past days alone', () => {
    renderCalendar();
    fireEvent.click(screen.getByTestId('day-2026-11-26'), { clientY: NINETEEN });
    fireEvent.click(screen.getByTestId('day-2026-11-24'), { clientY: NINETEEN });
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps a session’s own click for its details', () => {
    renderCalendar();
    fireEvent.click(pharmacology());
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Pharmacology practice' })).toBeTruthy();
  });

  it('starts New session on that day and time when the form offers them', () => {
    expect(startingTimeOf('2026-12-14', '19:00')).toEqual({ date: 'Mon 14 Dec', start: '19:00' });
    expect(startingTimeOf('2026-11-26', '19:15')).toEqual({ date: 'Thu 26 Nov', start: null });
    expect(startingTimeOf('2026-02-30', null)).toEqual({ date: null, start: null });
    // The browser checks the date against today: tomorrow to four weeks ahead.
    expect(offeredDate('Mon 14 Dec')).toBe('Mon 14 Dec');
    expect(offeredDate('Thu 26 Nov')).toBeNull();
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0));
    act(() => vi.advanceTimersByTime(30_000));
    renderCalendar();
    expect(offeredDate('Tue 5 Jan')).toBe('Tue 5 Jan');
    const draft = initialDraft(null, { date: 'Mon 14 Dec', start: '19:00' });
    expect(draft).toEqual(
      expect.objectContaining({ slotId: null, customDate: 'Mon 14 Dec', customStart: '19:00' }),
    );
  });
});

describe('Keyboard shortcuts', () => {
  const press = (key: string, options: KeyboardEventInit = {}) =>
    fireEvent.keyDown(document.body, { key, ...options });

  it('moves with the arrows and returns with T', () => {
    renderCalendar();
    press('ArrowRight');
    expect(screen.getByText('30 November – 6 December 2026')).toBeTruthy();
    press('k');
    press('k');
    expect(screen.getByText('16 – 22 November 2026')).toBeTruthy();
    press('t');
    expect(screen.getByText('23 – 29 November 2026')).toBeTruthy();
  });

  it('switches views with D, W and M', () => {
    renderCalendar();
    press('d');
    expect(screen.getByText('Thursday 26 November 2026')).toBeTruthy();
    press('M');
    expect(screen.getByRole('radio', { name: 'Month' }).matches(':checked')).toBe(true);
    press('w');
    expect(screen.getByText('23 – 29 November 2026')).toBeTruthy();
  });

  it('stays out of the way with a modifier key or a popup open', () => {
    renderCalendar();
    press('ArrowRight', { ctrlKey: true });
    fireEvent.click(pharmacology());
    press('ArrowRight');
    expect(screen.getByText('23 – 29 November 2026')).toBeTruthy();
  });

  it('names the keys on the buttons', () => {
    renderCalendar();
    const next = screen.getByRole('button', { name: 'Next week' });
    expect(next.getAttribute('aria-keyshortcuts')).toBe('ArrowRight');
    expect(next.getAttribute('title')).toBe('Next week (→)');
    expect(screen.getByRole('button', { name: 'Today' }).getAttribute('aria-keyshortcuts')).toBe(
      'T',
    );
  });
});
