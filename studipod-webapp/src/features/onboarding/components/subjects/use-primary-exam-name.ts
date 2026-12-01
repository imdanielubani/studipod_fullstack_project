'use client';

import { useQuery } from '@tanstack/react-query';

import { loadOnboardingApi, type OnboardingProgress } from '../../api';
import { onboardingKeys } from '../../hooks/use-onboarding';

const NO_COUNTRIES: readonly string[] = [];

/**
 * Name of the primary exam chosen in Step 4 ("Final FRCA"), from the same cached exam
 * catalogue the Exam step loads. Null when there is no exam, or until the catalogue loads.
 */
export function usePrimaryExamName(progress: OnboardingProgress): string | null {
  const countries = progress.answers.location?.countries ?? NO_COUNTRIES;
  const examId = progress.answers.exam?.exams[0]?.examId ?? null;

  const { data: exams } = useQuery({
    queryKey: onboardingKeys.catalogue('exams', countries),
    queryFn: async () => (await loadOnboardingApi()).listExams(countries),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: examId !== null && countries.length > 0,
  });

  if (!examId) return null;
  return exams?.find((exam) => exam.id === examId)?.name ?? null;
}
