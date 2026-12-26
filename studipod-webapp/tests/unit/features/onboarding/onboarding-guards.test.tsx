import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadAuthApi } from '@/features/authentication/api';
import { loadOnboardingApi, type OnboardingProgress } from '@/features/onboarding/api';
import { OnboardingStepView } from '@/features/onboarding/components/onboarding-step-view';
import { ResumeView } from '@/features/onboarding/components/resume-view';
import { SaveExitDialog } from '@/features/onboarding/components/save-exit-dialog';
import { ExitDraftProvider, useExitDraft } from '@/features/onboarding/hooks/use-exit-draft';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { blockingStep } from '@/features/onboarding/lib/steps';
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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => '/onboarding',
}));

const EMPTY: OnboardingProgress = {
  currentStep: 'welcome',
  completedSteps: [],
  summaries: {},
  completion: 0,
  answers: {},
  isFinished: false,
  hasPhoto: false,
};

const LOCATION = {
  countries: ['GB'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
} as const;

function renderWith(ui: ReactNode, progress: OnboardingProgress = EMPTY) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(onboardingKeys.progress, progress);
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  useSessionStore.setState({ session: null });
  window.history.pushState({}, '', '/onboarding');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('blockingStep', () => {
  it('sends steps after an unanswered required step back to it', () => {
    expect(blockingStep('visibility', {})).toBe('location');
    expect(blockingStep('profession', {})).toBe('location');
    expect(blockingStep('location', {})).toBeNull();
    expect(blockingStep('welcome', {})).toBeNull();
    expect(blockingStep('subjects', { location: LOCATION })).toBe('exam');
    expect(blockingStep('profession', { location: LOCATION })).toBeNull();
    expect(blockingStep('visibility', { location: LOCATION, exam: { exams: [] } })).toBeNull();
  });
});

describe('opening a step by its address', () => {
  it('redirects to the first required step that is missing', async () => {
    renderWith(<OnboardingStepView step="visibility" />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding/location'));
    expect(screen.queryByRole('heading', { name: 'Who can find you?' })).toBeNull();
  });

  it('sends a candidate who has finished to All set', async () => {
    renderWith(<OnboardingStepView step="subjects" />, {
      ...EMPTY,
      isFinished: true,
      answers: { location: LOCATION, exam: { exams: [] } },
    });

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding/all-set'));
  });

  it('still opens a step to change one answer from All set', () => {
    window.history.pushState({}, '', '/onboarding/subjects?from=setup');
    renderWith(<OnboardingStepView step="subjects" />, {
      ...EMPTY,
      isFinished: true,
      answers: { location: LOCATION, exam: { exams: [] } },
    });

    expect(screen.getByRole('heading', { name: 'Subjects & weak areas' })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('Start again', () => {
  it('is a link under the summary that asks before clearing anything', async () => {
    const api = await loadOnboardingApi();
    const restart = vi.spyOn(api, 'restart').mockResolvedValue(EMPTY);
    renderWith(
      <ResumeView
        progress={{ ...EMPTY, currentStep: 'profession', completedSteps: ['welcome'] }}
      />,
    );

    // Not in the Back position any more.
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByRole('dialog', { name: 'Start again from the beginning?' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Keep my answers' }));
    expect(restart).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear and start again' }));
    await waitFor(() => expect(restart).toHaveBeenCalled());
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/onboarding/welcome', { transitionTypes: ['nav-back'] }),
    );
  });
});

function SubjectsDraft({ subjects }: { subjects: readonly string[] }) {
  useExitDraft('subjects', () => (subjects.length > 0 ? { subjects, weakAreas: [] } : null));
  return null;
}

const LOGGED_OUT = '/login?reason=signed-out';

async function stubLogOut() {
  const auth = await loadAuthApi();
  return vi.spyOn(auth, 'logOut').mockResolvedValue(undefined);
}

describe('Save & exit', () => {
  it('saves the step that is open, then logs out (the app waits until set-up is done)', async () => {
    const logOut = await stubLogOut();
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep').mockResolvedValue(EMPTY);
    renderWith(
      <ExitDraftProvider>
        <SubjectsDraft subjects={['Pharmacology']} />
        <SaveExitDialog open onClose={() => undefined} />
      </ExitDraftProvider>,
    );

    expect(screen.queryByText(/remind you by email/)).toBeNull();
    expect(screen.getByText(/then log you out/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save & log out' }));

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('subjects', {
        subjects: ['Pharmacology'],
        weakAreas: [],
      }),
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith(LOGGED_OUT));
    expect(logOut).toHaveBeenCalledWith({ allDevices: false });
    expect(push).not.toHaveBeenCalledWith('/home');
  });

  it('logs out without saving when the open step has nothing complete', async () => {
    await stubLogOut();
    const api = await loadOnboardingApi();
    const saveStep = vi.spyOn(api, 'saveStep');
    renderWith(
      <ExitDraftProvider>
        <SubjectsDraft subjects={[]} />
        <SaveExitDialog open onClose={() => undefined} />
      </ExitDraftProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save & log out' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith(LOGGED_OUT));
    expect(saveStep).not.toHaveBeenCalled();
  });

  it('says when the save failed and offers to log out without it', async () => {
    await stubLogOut();
    const api = await loadOnboardingApi();
    vi.spyOn(api, 'saveStep').mockRejectedValue(new Error('offline'));
    renderWith(
      <ExitDraftProvider>
        <SubjectsDraft subjects={['Pharmacology']} />
        <SaveExitDialog open onClose={() => undefined} />
      </ExitDraftProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save & log out' }));

    expect(await screen.findByText('We couldn’t save this step')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Log out without saving' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(LOGGED_OUT));
  });
});
