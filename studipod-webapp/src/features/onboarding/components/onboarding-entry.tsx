'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import type { OnboardingProgress } from '../api';
import { ONBOARDING_ROUTES, stepRoute } from '../lib/steps';
import { ResumeView } from './resume-view';
import { StepGate } from './step-gate';

/** `/onboarding`: a first visit starts at Welcome; a returning candidate sees Welcome back. */
export function OnboardingEntry() {
  return <StepGate>{(progress) => <EntryRoute progress={progress} />}</StepGate>;
}

function isFresh(progress: OnboardingProgress): boolean {
  return progress.completedSteps.length === 0;
}

function EntryRoute({ progress }: { progress: OnboardingProgress }) {
  const router = useRouter();
  const destination = progress.isFinished
    ? ONBOARDING_ROUTES.allSet
    : isFresh(progress)
      ? stepRoute('welcome')
      : null;

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  return destination ? null : <ResumeView progress={progress} />;
}
