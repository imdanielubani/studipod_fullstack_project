'use client';

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';

import { NAV_BACK, NAV_FORWARD } from '@/components/motion/page-transition';

import { loadOnboardingApi, type AnswerFor, type OnboardingProgress } from '../api';
import {
  ONBOARDING_ROUTES,
  isEditingFromSetup,
  nextStep,
  previousStep,
  stepRoute,
  type StepId,
} from '../lib/steps';

export const onboardingKeys = {
  progress: ['onboarding', 'progress'] as const,
  catalogue: (...parts: readonly unknown[]) => ['onboarding', 'catalogue', ...parts] as const,
};

/** Saved answers and progress. Shared by the shell (tracker, completion) and every step. */
export function onboardingProgressOptions() {
  return queryOptions({
    queryKey: onboardingKeys.progress,
    queryFn: async () => (await loadOnboardingApi()).getProgress(),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useOnboardingProgress() {
  return useQuery(onboardingProgressOptions());
}

/**
 * Moves between steps with the directional slide (forward → from the right). A step opened
 * from setup complete ("Change your study days") goes back there instead: saving runs the
 * matching again with the new answer, and Back returns without changes.
 */
export function useStepNavigation(step: StepId) {
  const router = useRouter();

  const goNext = useCallback(() => {
    if (isEditingFromSetup()) {
      router.push(ONBOARDING_ROUTES.findingPartners, { transitionTypes: [NAV_FORWARD] });
      return;
    }
    const next = nextStep(step);
    router.push(next ? stepRoute(next) : ONBOARDING_ROUTES.findingPartners, {
      transitionTypes: [NAV_FORWARD],
    });
  }, [router, step]);

  const goBack = useCallback(() => {
    if (isEditingFromSetup()) {
      router.push(ONBOARDING_ROUTES.allSet, { transitionTypes: [NAV_BACK] });
      return;
    }
    const previous = previousStep(step);
    router.push(previous ? stepRoute(previous) : ONBOARDING_ROUTES.entry, {
      transitionTypes: [NAV_BACK],
    });
  }, [router, step]);

  return { goNext, goBack };
}

/**
 * Saves (or skips) a step when the candidate presses Continue, then moves on. If saving fails
 * the answers stay on screen and the step shows "We couldn’t save this step" with Try again.
 */
export function useSaveStep<S extends StepId>(step: S) {
  const queryClient = useQueryClient();
  const { goNext, goBack } = useStepNavigation(step);

  const onSaved = (progress: OnboardingProgress) => {
    queryClient.setQueryData(onboardingKeys.progress, progress);
    goNext();
  };

  const save = useMutation({
    mutationFn: async (answer: AnswerFor<S>) => (await loadOnboardingApi()).saveStep(step, answer),
    onSuccess: onSaved,
  });

  const skip = useMutation({
    mutationFn: async () => (await loadOnboardingApi()).skipStep(step),
    onSuccess: onSaved,
  });

  return {
    save: (answer: AnswerFor<S>) => {
      skip.reset();
      save.mutate(answer);
    },
    skip: () => {
      save.reset();
      skip.mutate();
    },
    goBack,
    isSaving: save.isPending || skip.isPending,
    hasError: save.isError || skip.isError,
  };
}
