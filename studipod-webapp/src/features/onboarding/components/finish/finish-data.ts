'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useSessionStore } from '@/stores/session-store';

import { loadOnboardingApi, type OnboardingProgress, type PartnerMatch } from '../../api';
import { onboardingKeys, useOnboardingProgress } from '../../hooks/use-onboarding';
import { REQUIRED_STEPS, stepRoute } from '../../lib/steps';

/**
 * Finishing needs the required steps (location and an exam). Opened any earlier, the
 * candidate is sent to the first required step still missing. True once finishing may run.
 */
export function useRequiredStepsDone(): boolean {
  const router = useRouter();
  const { data: progress } = useOnboardingProgress();
  const missing = progress
    ? REQUIRED_STEPS.find((step) => !progress.answers[step as keyof typeof progress.answers])
    : undefined;

  useEffect(() => {
    if (missing) router.replace(stepRoute(missing));
  }, [missing, router]);

  return Boolean(progress) && !missing;
}

export const finishKeys = {
  /** The finish call made by Finding your study partners. */
  finish: ['onboarding', 'finish'] as const,
  /** Suggested partners, written once Finding your study partners is done. */
  matches: ['onboarding', 'matches'] as const,
};

/**
 * Marks onboarding finished and returns the suggested partners. A query (not an effect) so
 * the call runs once even when strict mode mounts the screen twice; it is dropped as soon as
 * the screen leaves (`gcTime: 0`), so finishing again later asks again.
 */
export function useFinishOnboarding(enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: finishKeys.finish,
    queryFn: async () => (await loadOnboardingApi()).finish(),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * The partners shown on All set. Normally already in the cache from Finding your study
 * partners; after a page reload the finish call runs again and refreshes the progress too.
 */
export function useMatches(enabled: boolean) {
  const queryClient = useQueryClient();
  return useQuery({
    enabled,
    queryKey: finishKeys.matches,
    queryFn: async (): Promise<readonly PartnerMatch[]> => {
      const result = await (await loadOnboardingApi()).finish();
      queryClient.setQueryData(onboardingKeys.progress, result.progress);
      useSessionStore.getState().markOnboardingCompleted();
      return result.matches;
    },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Name of the candidate's primary exam ("Final FRCA"), looked up in the exam catalogue. */
export function usePrimaryExamName(progress: OnboardingProgress | undefined) {
  const countries = progress?.answers.location?.countries ?? [];
  const examId = progress?.answers.exam?.exams[0]?.examId;
  const query = useQuery({
    queryKey: onboardingKeys.catalogue('exams', [...countries].sort().join(',')),
    queryFn: async () => (await loadOnboardingApi()).listExams(countries),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: Boolean(examId) && countries.length > 0,
  });
  const name = query.data?.find((exam) => exam.id === examId)?.name ?? null;
  // Settled: the name is known, or it never will be (no exam, or the lookup failed).
  const isSettled = !examId || countries.length === 0 || query.isSuccess || query.isError;
  return { name, isSettled };
}

/** "Chidi Okafor" → "CO". */
export function initialsOf(displayName: string): string {
  return displayName
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}\p{N}]/gu, '').charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase('en-GB');
}

/**
 * Initials avatar colours, in rotation (design 10 · All set: green-600, rose-500, blue-500).
 * The palette has no tokens for these, so the raw values are used.
 */
export const AVATAR_COLOURS = ['#16a34a', '#f43f5e', '#3b82f6'] as const;
