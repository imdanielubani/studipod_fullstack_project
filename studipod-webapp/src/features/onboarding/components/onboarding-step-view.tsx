'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore, type ComponentType } from 'react';

import type { OnboardingProgress } from '../api';
import {
  ONBOARDING_ROUTES,
  blockingStep,
  isEditingFromSetup,
  stepRoute,
  type StepId,
} from '../lib/steps';
import { ExamDaysStep } from '../steps/exam-days-step';
import { ExamStep } from '../steps/exam-step';
import { LocationStep } from '../steps/location-step';
import { ProfessionStep } from '../steps/profession-step';
import { StudyStyleStep } from '../steps/study-style-step';
import { SubjectsStep } from '../steps/subjects-step';
import { VisibilityStep } from '../steps/visibility-step';
import { WelcomeStep } from '../steps/welcome-step';
import { StepGate } from './step-gate';

/** Every step receives the saved progress, so its form starts from the saved answers. */
export type StepProps = { progress: OnboardingProgress };

const STEPS: Record<StepId, ComponentType<StepProps>> = {
  welcome: WelcomeStep,
  location: LocationStep,
  profession: ProfessionStep,
  exam: ExamStep,
  'exam-days': ExamDaysStep,
  subjects: SubjectsStep,
  'study-style': StudyStyleStep,
  visibility: VisibilityStep,
};

const noSubscription = () => () => undefined;

/** `?from=setup`, read without touching `window` during the server render. */
function useIsEditingFromSetup(): boolean {
  return useSyncExternalStore(noSubscription, isEditingFromSetup, () => false);
}

export function OnboardingStepView({ step }: { step: StepId }) {
  return <StepGate>{(progress) => <GuardedStep step={step} progress={progress} />}</StepGate>;
}

/**
 * Opens a step only when it makes sense to:
 * - set-up already finished: back to All set (unless a step was opened from there to change
 *   one answer);
 * - a required step (location, exam) still unanswered before this one: to that step.
 */
function GuardedStep({ step, progress }: { step: StepId; progress: OnboardingProgress }) {
  const router = useRouter();
  const isEditing = useIsEditingFromSetup();
  const destination =
    progress.isFinished && !isEditing
      ? ONBOARDING_ROUTES.allSet
      : (() => {
          const blocked = blockingStep(step, progress.answers);
          return blocked ? stepRoute(blocked) : null;
        })();

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  if (destination) return null;
  const Step = STEPS[step];
  return <Step progress={progress} />;
}
