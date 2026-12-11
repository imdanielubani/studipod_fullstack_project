import type { Route } from 'next';

/**
 * The eight tracked onboarding steps, in order. Exam days follows the exam it belongs to,
 * so the exam, its month and its days are answered together.
 */
export const STEP_IDS = [
  'welcome',
  'location',
  'profession',
  'exam',
  'exam-days',
  'subjects',
  'study-style',
  'visibility',
] as const;

export type StepId = (typeof STEP_IDS)[number];

export const STEP_COUNT = STEP_IDS.length;

/** Steps that must be answered; every other step after Welcome can be skipped. */
export const REQUIRED_STEPS: readonly StepId[] = ['location', 'exam'];

/**
 * Where a candidate opening `step` must go instead, if anywhere: a step after an unanswered
 * required step (location, exam) leads back to the first of those, so nobody reaches later
 * steps, or the matching, without them. Earlier steps are always open for changes.
 */
export function blockingStep(
  step: StepId,
  answered: Partial<Record<StepId, unknown>>,
): StepId | null {
  const missing = REQUIRED_STEPS.find((required) => !answered[required]);
  if (!missing) return null;
  return STEP_IDS.indexOf(step) > STEP_IDS.indexOf(missing) ? missing : null;
}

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
