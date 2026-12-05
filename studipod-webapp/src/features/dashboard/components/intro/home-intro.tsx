'use client';

import { useState, useSyncExternalStore } from 'react';

import { hasSeenIntro, markIntroSeen } from '../../lib/intro-seen';
import { IntroTour, TOUR_STEPS, type TourStep } from './intro-tour';
import { WelcomeDialog } from './welcome-dialog';

type HomeIntroProps = {
  /** A new candidate's first visit shows it once; `?preview=intro` always does. */
  isForced: boolean;
  isNewCandidate: boolean;
  firstName?: string;
  exam: string;
};

type Stage = 'hidden' | 'welcome' | TourStep;

/** The flag only changes from this tab, through `finish`, which hides the intro itself. */
function subscribeNever(): () => void {
  return () => undefined;
}

/**
 * New-candidate intro (design "new user intro"): the welcome popup, then an optional
 * three-step tour of Find partners, Sessions and Messages. Skipping or finishing at any
 * point remembers it in this browser, so it shows on the first visit only.
 */
export function HomeIntro({ isForced, isNewCandidate, firstName, exam }: HomeIntroProps) {
  const [chosen, setStage] = useState<Stage>('welcome');
  // Whether it was seen is only known in the browser, so the server never shows it.
  const isDue = useSyncExternalStore(
    subscribeNever,
    () => isForced || (isNewCandidate && !hasSeenIntro()),
    () => false,
  );
  const [isDone, setIsDone] = useState(false);
  const stage: Stage = isDue && !isDone ? chosen : 'hidden';

  const finish = () => {
    markIntroSeen();
    setIsDone(true);
  };

  const step: TourStep | null = stage === 'hidden' || stage === 'welcome' ? null : stage;
  const index = step ? TOUR_STEPS.indexOf(step) : -1;

  return (
    <>
      <WelcomeDialog
        open={stage === 'welcome'}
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
