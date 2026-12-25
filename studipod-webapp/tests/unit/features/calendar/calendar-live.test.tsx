import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CalendarPage } from '@/features/calendar/components/calendar-page';
import { SyncPage } from '@/features/calendar/components/sync-page';
import { calendarExamsOf } from '@/features/calendar/lib/calendar-exams';
import {
  offsetMinutesOf,
  secondZoneDifference,
  zoneCity,
} from '@/features/calendar/lib/calendar-timezones';
import { useCalendarStore } from '@/features/calendar/lib/calendar-store';
import type { ExamsApi, MyExam } from '@/features/examinations/api';
import type { OnboardingProgress } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import type { AccountApi } from '@/features/settings/api/account';
import { createMockAccountApi } from '@/features/settings/api/account/mock-account-api';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: vi.fn(),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/calendar',
  useSearchParams: () => new URLSearchParams(),
}));

/** "http" for the API, "sample" for the built-in sample. */
const mode = vi.hoisted(() => ({ source: 'http' as 'http' | 'sample' }));
vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => mode.source,
}));
// The session lists aren't what these tests are about.
vi.mock('@/features/sessions/components/sessions-sync', () => ({ SessionsSync: () => null }));

const examsApi = { listMyExams: vi.fn<ExamsApi['listMyExams']>() };
vi.mock('@/features/examinations/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadExamsApi: () => Promise.resolve(examsApi),
}));

let accountApi: AccountApi;
vi.mock('@/features/settings/api/account', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadAccountApi: () => Promise.resolve(accountApi),
}));

const PLAB: MyExam = {
  id: 'gb-plab-1',
  name: 'PLAB 1',
  countryCode: 'GB',
  countryName: 'United Kingdom',
  categoryId: null,
  categoryName: null,
  organisation: 'GMC',
  isPrimary: true,
  isListed: true,
  examMonth: '2027-03',
  examDays: ['2027-03-10', '2027-03-11'],
  subjects: [],
  weakAreas: [],
};

/** Saved in Location & timezone and the exam days step: Lagos, and a 9:00 start on day 1. */
const PROGRESS: OnboardingProgress = {
  currentStep: 'visibility',
  completedSteps: ['welcome', 'location', 'exam', 'exam-days'],
  summaries: {},
  completion: 80,
  isFinished: false,
  hasPhoto: false,
  photoUrl: null,
  answers: {
    location: { countries: ['NG'], homeCountry: 'NG', regionId: 'lagos', timezone: 'Africa/Lagos' },
    'exam-days': {
      days: [
        { date: '2027-03-10', slot: 'morning', start: '09:00', end: '12:00' },
        { date: '2027-03-11', slot: 'afternoon', start: '', end: '' },
      ],
    },
  },
};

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

function renderPage(ui = <CalendarPage preview="default" initialView={null} initialDate={null} />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (mode.source === 'http') client.setQueryData(onboardingKeys.progress, PROGRESS);
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const zoneField = () => screen.getByRole('button', { name: /^Second timezone/ });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
  mode.source = 'http';
  useSessionsStore.getState().reset();
  useSessionsStore.setState({ status: 'ready', upcoming: [], history: [] });
  useCalendarStore.getState().reset();
  accountApi = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
  examsApi.listMyExams.mockReset().mockResolvedValue([PLAB]);
  notifyError.mockClear();
  push.mockClear();
  signIn();
  globalThis.__mediaMatches = undefined;
});

afterEach(() => {
  vi.useRealTimers();
  useSessionStore.setState({ session: null } as never);
});

describe('calendar exam days and timezones (helpers)', () => {
  it('takes the main exam’s days, with start times where saved', () => {
    const exams = calendarExamsOf(
      [
        { ...PLAB, isPrimary: false, examDays: [] },
        { ...PLAB, id: 'main', name: 'Main' },
      ],
      [{ date: '2027-03-11', start: '13:30' }],
    );
    expect(exams).toEqual({
      name: 'Main',
      days: [
        { id: 'main-day-1', date: '2027-03-10', time: null, number: 1 },
        { id: 'main-day-2', date: '2027-03-11', time: '13:30', number: 2 },
      ],
    });
    expect(calendarExamsOf([{ ...PLAB, examDays: [] }])).toBeNull();
    expect(calendarExamsOf([{ ...PLAB, isPrimary: false }])).toBeNull();
    expect(calendarExamsOf([])).toBeNull();
  });

  it('reads offsets and cities, following daylight saving', () => {
    expect(offsetMinutesOf('GMT+0')).toBe(0);
    expect(offsetMinutesOf('GMT-5')).toBe(-300);
    expect(offsetMinutesOf('GMT+5:30')).toBe(330);
    expect(zoneCity('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
    expect(secondZoneDifference('Europe/London', 'America/New_York', '2026-11-26')).toBe(-300);
    expect(secondZoneDifference('Africa/Lagos', 'Asia/Kolkata', '2026-11-26')).toBe(270);
  });
});

describe('Calendar with the API', () => {
  it('shows the main exam’s real days and the exam month banner', async () => {
    renderPage();

    expect(await screen.findByText('PLAB 1 · exam day 1')).toBeTruthy();
    expect(screen.getByText('PLAB 1 · exam day 2')).toBeTruthy();
    expect(screen.getByText(/· 9:00 AM$/)).toBeTruthy();
    expect(screen.queryByText(/Final FRCA/)).toBeNull();
    expect(examsApi.listMyExams).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'See March 2027 · 104 days to go' }));
    expect(
      screen.getByText(/^Exam days come from your onboarding \(PLAB 1 · March 2027\)/),
    ).toBeTruthy();
    expect(screen.getByText('PLAB 1 · 9:00 AM')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to November 2026' })).toBeTruthy();
  });

  it('shows no exam days card or banner without saved exam days', async () => {
    examsApi.listMyExams.mockResolvedValue([{ ...PLAB, examDays: [] }]);
    renderPage(<CalendarPage preview="default" initialView="month" initialDate="2027-03-10" />);

    await waitFor(() => expect(examsApi.listMyExams).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Your exam days' })).toBeNull();
    expect(screen.queryByText(/Exam days come from your onboarding/)).toBeNull();
    expect(screen.queryByText(/PLAB 1/)).toBeNull();
    expect(screen.queryByText(/Final FRCA/)).toBeNull();
  });

  it('hides the exam days while they can’t be read', async () => {
    examsApi.listMyExams.mockRejectedValue(new Error('offline'));
    renderPage();
    await waitFor(() => expect(examsApi.listMyExams).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Your exam days' })).toBeNull();
  });

  it('uses the saved region’s timezone and no second one until it is chosen', async () => {
    renderPage();

    expect(await screen.findByText('Africa/Lagos · GMT+1')).toBeTruthy();
    expect(
      screen.getByText(
        'Times in Africa/Lagos (GMT+1). Your partners see sessions in their own time.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Europe\/London/)).toBeNull();
    expect(screen.queryByText(/New York/)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(zoneField().textContent).toContain('None');
  });

  it('shows the second timezone saved with the account beside your own', async () => {
    await accountApi.updatePreferences({ secondTimeZone: 'America/New_York' });
    renderPage();

    expect(
      await screen.findByText(
        'Left column: New York (GMT-5). Right column: your time, Africa/Lagos (GMT+1).',
      ),
    ).toBeTruthy();
    // Six hours behind Lagos: 7:00 AM in Lagos is 1:00 AM in New York.
    expect(screen.getByText('1:00 AM')).toBeTruthy();
    expect(zoneField().textContent).toContain('New York');
  });

  it('saves a chosen second timezone, and None hides it again', async () => {
    renderPage();
    await screen.findByText('Africa/Lagos · GMT+1');

    fireEvent.click(zoneField());
    fireEvent.change(screen.getByRole('combobox', { name: 'Search timezones' }), {
      target: { value: 'Tokyo' },
    });
    fireEvent.click(screen.getByRole('option', { name: /^Tokyo/ }));
    await waitFor(async () =>
      expect((await accountApi.preferences()).secondTimeZone).toBe('Asia/Tokyo'),
    );
    expect(
      await screen.findByText(
        'Left column: Tokyo (GMT+9). Right column: your time, Africa/Lagos (GMT+1).',
      ),
    ).toBeTruthy();

    fireEvent.click(zoneField());
    fireEvent.click(screen.getByRole('option', { name: 'None' }));
    await waitFor(async () => expect((await accountApi.preferences()).secondTimeZone).toBeNull());
    expect(await screen.findByText(/^Times in Africa\/Lagos \(GMT\+1\)/)).toBeTruthy();
  });

  it('puts the second timezone back and says so when it can’t be saved', async () => {
    await accountApi.updatePreferences({ secondTimeZone: 'America/New_York' });
    renderPage();
    await screen.findByText(/^Left column: New York/);
    vi.spyOn(accountApi, 'updatePreferences').mockRejectedValue(new Error('offline'));
    // The toast is mocked, so nothing on the page changes when it shows: waitFor needs its
    // own timer to look again.
    vi.useRealTimers();

    fireEvent.click(zoneField());
    fireEvent.click(screen.getByRole('option', { name: 'None' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Your second timezone wasn’t saved' }),
      ),
    );
    expect(accountApi.updatePreferences).toHaveBeenCalledWith({ secondTimeZone: null });
    expect(await screen.findByText(/^Left column: New York/)).toBeTruthy();
  });

  it('shows the saved timezones on Sync calendar too', async () => {
    await accountApi.updatePreferences({ secondTimeZone: 'America/New_York' });
    renderPage(<SyncPage />);
    expect(await screen.findByText('Africa/Lagos · GMT+1')).toBeTruthy();
    await waitFor(() => expect(zoneField().textContent).toContain('New York'));
  });

  describe('on phones', () => {
    beforeEach(() => {
      globalThis.__mediaMatches = false;
    });

    it('lists the real exam days and opens their month', async () => {
      renderPage();
      expect(await screen.findByText('PLAB 1 · exam days')).toBeTruthy();
      expect(screen.getByText('10 Mar 2027 (9:00 AM) · 11 Mar')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /PLAB 1 · exam days/ }));
      expect(screen.getByRole('heading', { name: 'Exam days · PLAB 1' })).toBeTruthy();
      expect(screen.getByText('Exam day 1 · 9:00 AM')).toBeTruthy();
      expect(screen.getByText('Exam day 2')).toBeTruthy();
    });

    it('shows no exam days without saved ones', async () => {
      examsApi.listMyExams.mockResolvedValue([]);
      renderPage();
      await waitFor(() => expect(examsApi.listMyExams).toHaveBeenCalled());
      expect(screen.queryByRole('heading', { name: 'Your exam days' })).toBeNull();
      expect(screen.queryByText(/exam days$/)).toBeNull();
    });
  });
});

describe('Calendar with the built-in sample', () => {
  beforeEach(() => {
    mode.source = 'sample';
    useSessionsStore.getState().reset();
  });

  it('keeps the sample exam days and timezones, and asks no API', () => {
    renderPage();
    expect(screen.getByText('Final FRCA · exam day 1')).toBeTruthy();
    expect(screen.getByText('Europe/London · GMT+0')).toBeTruthy();
    const timezone = screen.getByRole('region', { name: 'Timezone' });
    expect(within(timezone).getByRole('switch', { name: 'Show a second timezone' })).toBeTruthy();
    expect(examsApi.listMyExams).not.toHaveBeenCalled();
  });
});
