import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  loadOnboardingApi,
  type OnboardingAnswers,
  type OnboardingProgress,
} from '@/features/onboarding/api';
import { ExamDaysStep } from '@/features/onboarding/steps/exam-days-step';
import { VisibilityStep } from '@/features/onboarding/steps/visibility-step';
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

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));

const BASE_ANSWERS: OnboardingAnswers = {
  location: {
    countries: ['GB'],
    homeCountry: 'GB',
    regionId: 'london',
    timezone: 'Europe/London',
  },
  profession: { professionId: 'medical-doctor', educationLevelId: 'postgraduate' },
  exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
};

function progressWith(answers: OnboardingAnswers): OnboardingProgress {
  return {
    currentStep: 'exam-days',
    completedSteps: [],
    summaries: {},
    completion: 65,
    answers,
    isFinished: false,
    hasPhoto: false,
  };
}

function renderStep(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const day = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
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
        onboardingCompleted: false,
        homeIntroSeen: true,
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('ExamDaysStep', () => {
  it('names the exam and opens on the exam month with nothing picked', async () => {
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    expect(screen.getByRole('heading', { name: 'When are you available to study?' })).toBeTruthy();
    expect(
      await screen.findByText(
        'Select the days you’re free to study for Final FRCA, then choose a time for each day.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    expect(screen.getByText('September 2027')).toBeTruthy();
    expect(screen.getByText('None yet')).toBeTruthy();
    expect(screen.getByText('No study days yet')).toBeTruthy();
    expect(screen.getByText(/^Times are in Europe\/London \(GMT[+-]\d+\)\./)).toBeTruthy();
  });

  it('adds picked days as sorted cards that default to the morning', () => {
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(day('Thursday 16 September 2027'));
    fireEvent.click(day('Wednesday 15 September 2027'));

    expect(day('Wednesday 15 September 2027').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 days')).toBeTruthy();
    const cards = screen.getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByText(/2027$/).textContent)).toEqual([
      'Wed 15 Sep 2027',
      'Thu 16 Sep 2027',
    ]);
    for (const label of ['Wed 15 Sep 2027', 'Thu 16 Sep 2027']) {
      expect((screen.getByLabelText(`Start time for ${label}`) as HTMLSelectElement).value).toBe(
        '09:00',
      );
      expect((screen.getByLabelText(`End time for ${label}`) as HTMLSelectElement).value).toBe(
        '12:00',
      );
    }

    fireEvent.click(screen.getByRole('button', { name: 'Remove Wed 15 Sep 2027' }));
    expect(screen.getByText('1 day')).toBeTruthy();
    expect(day('Wednesday 15 September 2027').getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the time choices in 12-hour time with AM and PM, and keeps 24-hour values', () => {
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(day('Wednesday 15 September 2027'));
    const select = (name: string) => screen.getByLabelText(name) as HTMLSelectElement;
    const start = select('Start time for Wed 15 Sep 2027');
    const labels = Array.from(start.options, (option) => option.textContent);
    const values = Array.from(start.options, (option) => option.value);

    expect(labels[0]).toBe('6:00 AM');
    expect(labels).toContain('9:30 AM');
    expect(labels.at(-1)).toBe('12:00 PM');
    expect(values[0]).toBe('06:00');
    expect(values.at(-1)).toBe('12:00');
    expect(labels.some((label) => /^\d\d:\d\d$/.test(label ?? ''))).toBe(false);
    expect(start.selectedOptions[0]?.textContent).toBe('9:00 AM');

    fireEvent.click(screen.getByRole('radio', { name: 'Evening' }));
    const end = select('End time for Wed 15 Sep 2027');
    fireEvent.change(end, { target: { value: '23:30' } });
    expect(end.value).toBe('23:30');
    expect(end.selectedOptions[0]?.textContent).toBe('11:30 PM');
    expect(screen.getByText('Any time between 6:00 PM and 11:30 PM')).toBeTruthy();
  });

  it('lets each part of the day be narrowed to the candidate’s own times', async () => {
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep');
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(day('Wednesday 15 September 2027'));
    const optionsOf = (name: string) =>
      Array.from((screen.getByLabelText(name) as HTMLSelectElement).options, (o) => o.value);
    const start = 'Start time for Wed 15 Sep 2027';
    const end = 'End time for Wed 15 Sep 2027';

    expect(screen.queryByRole('radio', { name: 'Custom' })).toBeNull();
    // Morning: only morning times, starting from the preset hours.
    expect(optionsOf(start)[0]).toBe('06:00');
    expect(optionsOf(start).at(-1)).toBe('12:00');
    expect(screen.getByText('Any time between 6:00 AM and 12:00 PM')).toBeTruthy();

    // Afternoon: switches to the afternoon hours and window.
    fireEvent.click(screen.getByRole('radio', { name: 'Afternoon' }));
    expect((screen.getByLabelText(start) as HTMLSelectElement).value).toBe('13:00');
    expect(optionsOf(end)).toEqual(expect.arrayContaining(['12:00', '18:00']));
    expect(optionsOf(end)).not.toContain('18:30');

    // Evening, narrowed to 19:30 – 21:30.
    fireEvent.click(screen.getByRole('radio', { name: 'Evening' }));
    fireEvent.change(screen.getByLabelText(start), { target: { value: '19:30' } });
    fireEvent.change(screen.getByLabelText(end), { target: { value: '21:30' } });
    expect(optionsOf(start)).not.toContain('17:30');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('exam-days', {
        days: [{ date: '2027-09-15', slot: 'evening', start: '19:30', end: '21:30' }],
      }),
    );
  });

  it('checks the chosen times and saves every day with its hours', async () => {
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep');
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(day('Wednesday 15 September 2027'));
    fireEvent.click(day('Thursday 16 September 2027'));
    const [, thursday] = screen.getAllByRole('listitem');
    fireEvent.click(within(thursday!).getByRole('radio', { name: 'Afternoon' }));
    const end = within(thursday!).getByLabelText('End time for Thu 16 Sep 2027');
    fireEvent.change(end, { target: { value: '12:30' } });

    expect(screen.getByText('Choose an end time after the start time')).toBeTruthy();
    expect(end.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(saveStep).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(end);

    fireEvent.change(within(thursday!).getByLabelText('Start time for Thu 16 Sep 2027'), {
      target: { value: '13:30' },
    });
    fireEvent.change(end, { target: { value: '16:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('exam-days', {
        days: [
          { date: '2027-09-15', slot: 'morning', start: '09:00', end: '12:00' },
          { date: '2027-09-16', slot: 'afternoon', start: '13:30', end: '16:00' },
        ],
      }),
    );
  });

  it('asks the skip question when Continue is pressed with no days picked', async () => {
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep');
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('dialog', { name: 'Skip study days?' })).toBeTruthy();
    expect(saveStep).not.toHaveBeenCalled();
  });

  it('moves through the grid with the keyboard', () => {
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);
    const grid = screen.getByRole('grid');

    // Nothing picked: the month's first day takes focus.
    expect(day('Wednesday 1 September 2027').tabIndex).toBe(0);
    day('Wednesday 1 September 2027').focus();

    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(day('Thursday 2 September 2027'));
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(day('Thursday 9 September 2027'));
    fireEvent.keyDown(grid, { key: 'PageDown' });
    expect(screen.getByText('October 2027')).toBeTruthy();
    expect(document.activeElement).toBe(day('Saturday 9 October 2027'));
  });

  it('dims past days and does not let them be picked', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 8, 10, 12));
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    const past = day('Sunday 5 September 2027');
    expect(past.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(past);
    expect(screen.getByText('None yet')).toBeTruthy();
    expect(day('Friday 10 September 2027, today')).toBeTruthy();
  });

  it('changes month and year from the picker', () => {
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    const monthButton = screen.getByRole('button', {
      name: 'September 2027, choose month and year',
    });
    fireEvent.click(monthButton);
    expect(monthButton.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Next year' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mar' }));

    expect(screen.getByText('March 2028')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mar' })).toBeNull();
  });

  it('asks before skipping and skips on confirm', async () => {
    const api = await loadOnboardingApi();
    const skipStep = vi.spyOn(api, 'skipStep');
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Skip for now' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Skip study days?' });
    expect(
      within(dialog).getByText(
        'We match you with people who are free to study at the same times, so matches are less accurate without your study days. You can add them later in Availability.',
      ),
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(skipStep).toHaveBeenCalledWith('exam-days'));
  });

  it('uses the shorter skip copy on phones', async () => {
    const api = await loadOnboardingApi();
    const skipStep = vi.spyOn(api, 'skipStep');
    globalThis.__mediaMatches = false;
    renderStep(<ExamDaysStep progress={progressWith(BASE_ANSWERS)} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Skip for now' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Skip study days?' });
    expect(
      within(dialog).getByText(
        'Matches are less accurate without your study days. You can add them later in Availability.',
      ),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back' }));
    expect(dialog.hasAttribute('data-closing')).toBe(true);
    expect(skipStep).not.toHaveBeenCalled();
  });
});

describe('VisibilityStep', () => {
  const answers: OnboardingAnswers = {
    ...BASE_ANSWERS,
    'exam-days': {
      days: [
        { date: '2027-09-15', slot: 'morning', start: '09:00', end: '12:00' },
        { date: '2027-09-16', slot: 'afternoon', start: '13:30', end: '16:00' },
      ],
    },
  };

  it('defaults to candidates preparing for the exam and previews the profile', async () => {
    renderStep(<VisibilityStep progress={progressWith(answers)} />);

    const recommended = screen.getByRole('radio', { name: /Candidates preparing for my exam/ });
    expect((recommended as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('Recommended')).toBeTruthy();
    expect(
      await screen.findByText(
        'Shown in search and recommendations for Final FRCA.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    expect(
      screen.getAllByRole('switch').every((item) => item.getAttribute('aria-checked') === 'true'),
    ).toBe(true);

    expect(screen.getByText('DU')).toBeTruthy();
    expect(screen.getByText('Daniel Ubani')).toBeTruthy();
    expect(
      await screen.findByText('Medical doctor · Postgraduate degree', {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(await screen.findByText('Final FRCA · 15–16 Sep 2027')).toBeTruthy();
    expect(await screen.findByText(/^London, UK · GMT[+-]\d+$/)).toBeTruthy();
    expect(screen.getByText('Wed 15 Sep (morning) · Thu 16 Sep (1:30 PM)')).toBeTruthy();
  });

  it('hides preview lines as the switches turn off', async () => {
    renderStep(<VisibilityStep progress={progressWith(answers)} />);
    await screen.findByText('Medical doctor · Postgraduate degree', {}, { timeout: 3_000 });
    await screen.findByText('Final FRCA · 15–16 Sep 2027');

    fireEvent.click(screen.getByRole('switch', { name: 'Show my profession' }));
    expect(screen.getByText('Postgraduate degree')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Show my educational level' }));
    expect(screen.queryByText(/Postgraduate degree/)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Show my exam month, date and year' }));
    expect(screen.getByText('Final FRCA')).toBeTruthy();
    expect(screen.queryByText('Study days')).toBeNull();
  });

  it('saves the choices with Finish setup and moves on', async () => {
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep');
    renderStep(<VisibilityStep progress={progressWith(answers)} />);

    expect(screen.queryByRole('button', { name: /Skip/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /Only people I invite/ }));
    fireEvent.click(screen.getByRole('switch', { name: 'Show my exam month, date and year' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('visibility', {
        visibility: 'invite-only',
        showProfession: true,
        showEducationLevel: true,
        showExamDate: false,
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalled(), { timeout: 3_000 });
    expect(push.mock.calls[0]?.[0]).toBe('/onboarding/finding-partners');
  });
});
