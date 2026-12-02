import type { Route } from 'next';

/** The eight tracked onboarding steps, in order (design 11 · Onboarding & Profile Setup). */
export const STEP_IDS = [
  'welcome',
  'location',
  'profession',
  'exam',
  'subjects',
  'study-style',
  'exam-days',
  'visibility',
] as const;

export type StepId = (typeof STEP_IDS)[number];

export const STEP_COUNT = STEP_IDS.length;

/** Steps that must be answered; every other step after Welcome can be skipped. */
export const REQUIRED_STEPS: readonly StepId[] = ['location', 'exam'];

export const ONBOARDING_ROUTES = {
  entry: '/onboarding' as Route,
  findingPartners: '/onboarding/finding-partners' as Route,
  allSet: '/onboarding/all-set' as Route,
} as const;

export function stepRoute(step: StepId): Route {
  return `/onboarding/${step}` as Route;
}

/** `?from=setup`: the step was opened from the setup-complete screen to change one answer. */
const FROM_SETUP = 'setup';

/** A step opened from setup complete: saving returns there, Back returns without changes. */
export function editFromSetupRoute(step: StepId): Route {
  return `/onboarding/${step}?from=${FROM_SETUP}` as Route;
}

/** Whether the current page was opened from setup complete (read in event handlers only). */
export function isEditingFromSetup(): boolean {
  return (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('from') === FROM_SETUP
  );
}

/** 1-based position, as shown in "Step 3 of 8". */
export function stepNumber(step: StepId): number {
  return STEP_IDS.indexOf(step) + 1;
}

export function isStepId(value: string | null | undefined): value is StepId {
  return (STEP_IDS as readonly string[]).includes(value ?? '');
}

export function nextStep(step: StepId): StepId | null {
  return STEP_IDS[STEP_IDS.indexOf(step) + 1] ?? null;
}

export function previousStep(step: StepId): StepId | null {
  return STEP_IDS[STEP_IDS.indexOf(step) - 1] ?? null;
}

/** The step a URL such as `/onboarding/exam` belongs to, if any. */
export function stepFromPath(pathname: string): StepId | null {
  const segment = pathname.split('/')[2];
  return isStepId(segment) ? segment : null;
}
