import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingProgress } from '@/features/onboarding/api/contract';
import { createMockOnboardingApi } from '../../../support/mocks/onboarding/mock-onboarding-api';
import { ResumeView } from '@/features/onboarding/components/resume-view';
import { StepTracker } from '@/features/onboarding/components/step-tracker';
import { renderHook } from '@testing-library/react';

import { useStepNavigation } from '@/features/onboarding/hooks/use-onboarding';
import {
  editFromSetupRoute,
  isStepId,
  nextStep,
  previousStep,
  stepFromPath,
  stepNumber,
} from '@/features/onboarding/lib/steps';
import { WelcomeStep } from '@/features/onboarding/steps/welcome-step';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => '/onboarding',
}));

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const EMPTY_PROGRESS: OnboardingProgress = {
  currentStep: 'welcome',
  completedSteps: [],
  summaries: {},
  completion: 0,
  answers: {},
  isFinished: false,
  hasPhoto: false,
};

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  useSessionStore.setState({ session: null });
});

describe('onboarding steps', () => {
  it('orders the eight steps and maps URLs to them', () => {
    expect(stepNumber('welcome')).toBe(1);
    expect(stepNumber('visibility')).toBe(8);
    expect(nextStep('exam')).toBe('exam-days');
    expect(nextStep('exam-days')).toBe('subjects');
    expect(nextStep('visibility')).toBeNull();
    expect(previousStep('welcome')).toBeNull();
    expect(stepFromPath('/onboarding/study-style')).toBe('study-style');
    expect(stepFromPath('/onboarding/all-set')).toBeNull();
    expect(isStepId('profile')).toBe(false);
  });
});

describe('mock onboarding API', () => {
  it('weights profile completion like the design (0 → 10 → 40 → 55 → … → 100%)', async () => {
    const api = createMockOnboardingApi();
    expect((await api.getProgress()).completion).toBe(0);
    expect((await api.saveStep('welcome', {})).completion).toBe(10);
    await api.saveStep('location', {
      countries: ['GB'],
      homeCountry: 'GB',
      regionId: 'london',
      timezone: 'Europe/London',
    });
    const afterProfession = await api.saveStep('profession', {
      professionId: 'medical-doctor',
      educationLevelId: 'postgraduate',
    });
    expect(afterProfession.completion).toBe(40);
    expect(afterProfession.summaries).toMatchObject({
      location: 'United Kingdom · London',
      profession: 'Medical doctor · Postgraduate',
    });
    const afterExam = await api.saveStep('exam', {
      exams: [{ examId: 'gb-final-frca', month: '2027-09' }],
    });
    expect(afterExam.completion).toBe(55);
    expect(afterExam.summaries.exam).toBe('Final FRCA · Sep 2027');
    expect(afterExam.currentStep).toBe('exam-days');
  }, 15_000);

  it('skipping a step completes it without counting towards completion', async () => {
    const api = createMockOnboardingApi();
    await api.saveStep('welcome', {});
    const progress = await api.skipStep('profession');
    expect(progress.completedSteps).toEqual(['welcome', 'profession']);
    expect(progress.completion).toBe(10);
    expect(progress.currentStep).toBe('location');
  });

  it('refuses photos over 5 MB', async () => {
    const api = createMockOnboardingApi();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'me.jpg', { type: 'image/jpeg' });
    await expect(api.uploadPhoto(big)).rejects.toMatchObject({ code: 'PHOTO_TOO_LARGE' });
  });
});

describe('StepTracker', () => {
  it('marks done steps with their summary and the current step as in progress', () => {
    renderWithProviders(
      <StepTracker
        current="location"
        completed={['welcome']}
        summaries={{ location: 'United Kingdom · London' }}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(8);
    expect(within(items[0] as HTMLElement).getByText('Getting started')).toBeTruthy();
    expect((items[1] as HTMLElement).getAttribute('aria-current')).toBe('step');
    expect(within(items[1] as HTMLElement).getByText('In progress')).toBeTruthy();
    expect(within(items[2] as HTMLElement).getByText('3')).toBeTruthy();
  });
});

describe('WelcomeStep', () => {
  it('greets the candidate by name and lists what they will set up', () => {
    useSessionStore.setState({
      session: {
        accessToken: 't',
        accessTokenExpiresAt: '2099-01-01T00:00:00Z',
        candidate: {
          id: 'c1',
          email: 'daniel@example.com',
          firstName: 'Daniel',
          lastName: 'Ubani',
          emailVerified: true,
          onboardingCompleted: false,
          homeIntroSeen: true,
        },
      },
    });
    renderWithProviders(<WelcomeStep progress={EMPTY_PROGRESS} />);

    expect(screen.getByRole('heading', { name: 'Welcome to StudiPod, Daniel' })).toBeTruthy();
    expect(screen.getByText('When you’re free to study')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Let’s get started' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });
});

describe('ResumeView', () => {
  it('shows what is saved and continues where the candidate left off', () => {
    renderWithProviders(
      <ResumeView
        progress={{
          ...EMPTY_PROGRESS,
          currentStep: 'exam-days',
          completedSteps: ['welcome', 'location', 'profession', 'exam'],
          summaries: {
            location: 'United Kingdom · London',
            profession: 'Medical doctor · Postgraduate',
            exam: 'Final FRCA · Sep 2027',
          },
          completion: 55,
        }}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(
      screen.getByText('You’re on step 5 of 8. Everything you’ve saved so far is below.'),
    ).toBeTruthy();
    expect(screen.getByText('Final FRCA · Sep 2027')).toBeTruthy();
    expect(screen.getByText('Next: Study days')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continue where I left off' }));
    expect(push).toHaveBeenCalledWith('/onboarding/exam-days', {
      transitionTypes: ['nav-forward'],
    });
  });
});

describe('changing one answer from setup complete', () => {
  it('saves back to the matching and returns to All set on Back', () => {
    expect(editFromSetupRoute('exam-days')).toBe('/onboarding/exam-days?from=setup');
    window.history.pushState({}, '', '/onboarding/exam-days?from=setup');
    const { result } = renderHook(() => useStepNavigation('exam-days'));

    result.current.goNext();
    expect(push).toHaveBeenLastCalledWith('/onboarding/finding-partners', {
      transitionTypes: ['nav-forward'],
    });
    result.current.goBack();
    expect(push).toHaveBeenLastCalledWith('/onboarding/all-set', {
      transitionTypes: ['nav-back'],
    });

    window.history.pushState({}, '', '/onboarding/exam-days');
    result.current.goNext();
    expect(push).toHaveBeenLastCalledWith('/onboarding/subjects', {
      transitionTypes: ['nav-forward'],
    });
  });
});
