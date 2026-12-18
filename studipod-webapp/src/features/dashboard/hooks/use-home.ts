'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';

import { myExamsOptions } from '@/features/examinations/hooks/use-exams';

import { loadHomeApi } from '../api';

export const homeKeys = {
  summary: ['home', 'summary'] as const,
};

const STALE_MS = 30_000;

/** This week's sessions and practice time, and what the profile is missing. */
export function homeSummaryOptions() {
  return queryOptions({
    queryKey: homeKeys.summary,
    queryFn: async () => (await loadHomeApi()).summary(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useHomeSummary() {
  return useQuery(homeSummaryOptions());
}

/**
 * The candidate's main exam (the first in My exams), from the same cache as My exams.
 * Only asked for when Home shows live data.
 */
export function useMainExam(enabled: boolean) {
  return useQuery({
    ...myExamsOptions(),
    select: (exams) => exams.find((exam) => exam.isPrimary) ?? exams[0] ?? null,
    enabled,
  });
}
