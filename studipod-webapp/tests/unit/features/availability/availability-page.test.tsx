import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AvailabilityPage } from '@/features/availability/components/availability-page';
import {
  loadOnboardingApi,
  type ExamDay,
  type OnboardingAnswers,
  type OnboardingProgress,
} from '@/features/onboarding/api';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const { createMockOnboardingApi } =
    await import('../../../support/mocks/onboarding/mock-onboarding-api');
  const api = createMockOnboardingApi();
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    loadOnboardingApi: () => Promise.resolve(api),
  };
});

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const PAST: ExamDay = { date: '2026-12-10', slot: 'evening', start: '18:00', end: '21:00' };
const THURSDAY: ExamDay = { date: '2026-12-17', slot: 'evening', start: '18:00', end: '21:00' };
const SATURDAY: ExamDay = { date: '2026-12-19', slot: 'morning', start: '09:00', end: '12:00' };

const BASE_ANSWERS: OnboardingAnswers = {
  location: { countries: ['GB'], homeCountry: 'GB', regionId: 'london', timezone: 'Europe/London' },
  profession: { professionId: 'medical-doctor', educationLevelId: 'postgraduate' },
  exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
};

function progressWith(days: readonly ExamDay[] | null): OnboardingProgress {
  return {
    currentStep: 'visibility',
    completedSteps: [],
    summaries: {},
    completion: 100,
    answers: days ? { ...BASE_ANSWERS, 'exam-days': { days } } : BASE_ANSWERS,
    isFinished: true,
    hasPhoto: false,
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <AvailabilityPage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

async function withProgress(days: readonly ExamDay[] | null) {
  const api = await loadOnboardingApi();
  vi.spyOn(api, 'getProgress').mockResolvedValue(progressWith(days));
  const saveStep = vi
    .spyOn(api, 'saveStep')
    .mockImplementation(async (_step, answer) =>
      progressWith((answer as { days: readonly ExamDay[] }).days),
    );
  return { api, saveStep };
}

const day = (name: string) => screen.getByRole('button', { name });
const saveButton = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 14, 10, 0));
  useSessionStore.setState({
    session: {
      accessToken: 'token',
      accessTokenExpiresAt: '2030-01-01T00:00:00Z',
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
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('AvailabilityPage', () => {
  it('shows the study days from onboarding that are still ahead, with a summary', async () => {
    await withProgress([PAST, THURSDAY, SATURDAY]);
    renderPage();

    expect(await screen.findByText('Thu 17 Dec 2026')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Availability' })).toBeTruthy();
    expect(screen.getByText('Sat 19 Dec 2026')).toBeTruthy();
    expect(screen.queryByText('Thu 10 Dec 2026')).toBeNull();
    expect(screen.getByText('2 study days ahead · next Thu 17 Dec, 6:00 PM–9:00 PM')).toBeTruthy();
    expect(day('Thursday 17 December 2026').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Times are in Europe/London (GMT+0).')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Change your timezone in Settings' }).getAttribute('href'),
    ).toBe('/settings/location');
    expect(saveButton().disabled).toBe(true);
  });

  it('saves a new day with the days already saved, earlier ones included', async () => {
    const { saveStep } = await withProgress([PAST, THURSDAY, SATURDAY]);
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    fireEvent.click(day('Monday 21 December 2026'));
    fireEvent.click(screen.getAllByRole('radio', { name: 'Evening' }).at(-1)!);

    expect(screen.getByText('You have changes that aren’t saved yet.')).toBeTruthy();
    expect(
      screen.getByText('3 study days ahead · mostly evenings · next Thu 17 Dec, 6:00 PM–9:00 PM'),
    ).toBeTruthy();
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('exam-days', {
        days: [
          PAST,
          THURSDAY,
          SATURDAY,
          { date: '2026-12-21', slot: 'evening', start: '18:00', end: '21:00' },
        ],
      }),
    );
    await waitFor(() => expect(saveButton().disabled).toBe(true));
    expect(screen.queryByText('You have changes that aren’t saved yet.')).toBeNull();
  });

  it('puts back the saved days on Discard changes', async () => {
    const { saveStep } = await withProgress([THURSDAY]);
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Thu 17 Dec 2026' }));
    expect(screen.getByText('No study days yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));

    expect(screen.getByText('Thu 17 Dec 2026')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(saveStep).not.toHaveBeenCalled();
  });

  it('will not save a day whose end is before its start', async () => {
    const { saveStep } = await withProgress([THURSDAY]);
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    const end = screen.getByLabelText('End time for Thu 17 Dec 2026');
    fireEvent.change(end, { target: { value: '18:00' } });
    expect(screen.getByText('Choose an end time after the start time')).toBeTruthy();
    fireEvent.click(saveButton());

    expect(saveStep).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(end);
  });

  it('keeps the changes and offers Try again when saving fails', async () => {
    const { saveStep } = await withProgress([THURSDAY]);
    saveStep.mockRejectedValueOnce(new Error('offline'));
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    fireEvent.click(day('Saturday 19 December 2026'));
    fireEvent.click(saveButton());

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('We couldn’t save your study days')).toBeTruthy();
    expect(screen.getByText('Sat 19 Dec 2026')).toBeTruthy();

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(saveStep).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('shows the empty list for someone who skipped their study days', async () => {
    await withProgress(null);
    renderPage();

    expect(await screen.findByText('No study days ahead')).toBeTruthy();
    expect(screen.getByText('No study days yet')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
  });

  it('offers Try again when the study days can’t be loaded', async () => {
    const api = await loadOnboardingApi();
    const getProgress = vi.spyOn(api, 'getProgress').mockRejectedValue(new Error('offline'));
    renderPage();

    // The saved answers are asked for twice (one retry) before the error shows.
    const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(within(alert).getByText('We couldn’t load your study days')).toBeTruthy();
    getProgress.mockResolvedValue(progressWith([THURSDAY]));
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Thu 17 Dec 2026')).toBeTruthy();
  });

  it('shows one week at a time in the week view, with only that week’s days listed', async () => {
    await withProgress([THURSDAY, { ...SATURDAY, date: '2026-12-26' }]);
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    fireEvent.click(screen.getByRole('radio', { name: 'Week' }));
    expect(screen.getByText('14 Dec – 20 Dec 2026')).toBeTruthy();
    expect(
      day('Thursday 17 December 2026, evening 6:00 PM–9:00 PM').getAttribute('aria-pressed'),
    ).toBe('true');
    expect(day('Monday 14 December 2026, today').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('heading', { name: 'Study days this week' })).toBeTruthy();
    expect(screen.queryByText('Sat 26 Dec 2026')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Previous week' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByText('21 Dec – 27 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Sat 26 Dec 2026')).toBeTruthy();
    expect(screen.queryByText('Thu 17 Dec 2026')).toBeNull();

    fireEvent.click(day('Tuesday 22 December 2026'));
    expect(screen.getByText('Tue 22 Dec 2026')).toBeTruthy();
    expect(
      screen.getByText('3 study days ahead · mostly mornings · next Thu 17 Dec, 6:00 PM–9:00 PM'),
    ).toBeTruthy();
  });

  it('repeats a day every week, sums it up, and saves every copy', async () => {
    const { saveStep } = await withProgress([THURSDAY]);
    renderPage();
    await screen.findByText('Thu 17 Dec 2026');

    fireEvent.click(screen.getByRole('button', { name: 'Repeat every Thursday' }));
    const dialog = await screen.findByRole('dialog', { name: 'Repeat every Thursday' });
    // The exam is in September 2027, so "until your exam" is offered and chosen first.
    expect(
      (
        within(dialog).getByRole('radio', {
          name: 'Until your exam month ends, Thu 30 Sep 2027',
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    fireEvent.click(within(dialog).getByRole('radio', { name: '4 weeks, until Thu 7 Jan 2027' }));
    expect(within(dialog).getByText('Adds 3 days.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Repeat' }));

    expect(await screen.findByText('Thu 7 Jan 2027')).toBeTruthy();
    expect(screen.getByText('Every Thursday, evening 6:00 PM–9:00 PM')).toBeTruthy();
    expect(screen.getByText('4 days, Thu 17 Dec 2026 to Thu 7 Jan 2027')).toBeTruthy();

    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('exam-days', {
        days: ['2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07'].map((date) => ({
          ...THURSDAY,
          date,
        })),
      }),
    );
  });

  it('removes every day of a weekly run at once', async () => {
    const weekly = ['2026-12-17', '2026-12-24', '2026-12-31'].map((date) => ({
      ...THURSDAY,
      date,
    }));
    await withProgress([...weekly, SATURDAY]);
    renderPage();
    await screen.findByText('Every Thursday, evening 6:00 PM–9:00 PM');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove every Thursday, Thu 17 Dec 2026 to Thu 31 Dec 2026',
      }),
    );
    expect(screen.queryByText('Thu 24 Dec 2026')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Every week' })).toBeNull();
    expect(screen.getByText('Sat 19 Dec 2026')).toBeTruthy();
    expect(screen.getByText('You have changes that aren’t saved yet.')).toBeTruthy();
  });
});
