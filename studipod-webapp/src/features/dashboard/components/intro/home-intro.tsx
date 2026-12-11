'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { loadOnboardingApi } from '@/features/onboarding/api';
import { useSessionStore } from '@/stores/session-store';

import { IntroTour, TOUR_STEPS, type TourStep } from './intro-tour';
import { WelcomeDialog } from './welcome-dialog';

/** A dropped connection gets two more tries before the intro may show again next time. */
const SAVE_RETRIES = 2;

type HomeIntroProps = {
  /** `?preview=intro`: always shown, and nothing is saved to the account. */
  isForced: boolean;
  firstName?: string;
  exam: string;
};

type Stage = 'welcome' | TourStep;

/**
 * New-candidate intro (design "new user intro"): the welcome popup, then an optional
 * three-step tour of Find partners, Sessions and Messages. Shown once per account, after
 * profile set-up is finished: until the account's `homeIntroSeen` is true, on whichever
 * device the candidate opens Home.
 * Skipping or finishing at any point saves it to the account.
 */
export function HomeIntro({ isForced, firstName, exam }: HomeIntroProps) {
  const candidate = useSessionStore((state) => state.session?.candidate);
  const markSeenLocally = useSessionStore((state) => state.markHomeIntroSeen);
  const [stage, setStage] = useState<Stage>('welcome');
  const [isDone, setIsDone] = useState(false);
  const saveSeen = useMutation({
    mutationFn: async () => (await loadOnboardingApi()).markHomeIntroSeen(),
    retry: SAVE_RETRIES,
  });

  // "Your profile is ready" waits until set-up is finished (Save & exit lands here early).
  const isDue =
    isForced ||
    (candidate !== undefined && candidate.onboardingCompleted && !candidate.homeIntroSeen);
  const isOpen = isDue && !isDone;

  const finish = () => {
    setIsDone(true);
    if (isForced || !candidate) return;
    // Hidden at once on this device; if saving still fails, the account shows it next time.
    markSeenLocally();
    saveSeen.mutate();
  };

  const step: TourStep | null = isOpen && stage !== 'welcome' ? stage : null;
  const index = step ? TOUR_STEPS.indexOf(step) : -1;

  return (
    <>
      <WelcomeDialog
        open={isOpen && stage === 'welcome'}
        firstName={firstName}
        exam={exam}
        onSkip={finish}
        onStartTour={() => setStage(TOUR_STEPS[0])}
      />
      <IntroTour
        step={step}
        exam={exam}
        onBack={() => setStage(TOUR_STEPS[index - 1] ?? 'welcome')}
        onNext={() => setStage(TOUR_STEPS[index + 1] ?? 'welcome')}
        onFinish={finish}
      />
    </>
  );
}
