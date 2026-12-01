'use client';

import type { ComponentType } from 'react';

import type { OnboardingProgress } from '../api';
import type { StepId } from '../lib/steps';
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
  subjects: SubjectsStep,
  'study-style': StudyStyleStep,
  'exam-days': ExamDaysStep,
  visibility: VisibilityStep,
};

export function OnboardingStepView({ step }: { step: StepId }) {
  const Step = STEPS[step];
  return <StepGate>{(progress) => <Step progress={progress} />}</StepGate>;
}
