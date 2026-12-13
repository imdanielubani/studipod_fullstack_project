'use client';

import { useQuery } from '@tanstack/react-query';

import { loadExamsApi } from '@/features/examinations/api';
import { examsKeys } from '@/features/examinations/hooks/use-exams';

import { loadHomeApi } from '../api';

export const homeKeys = {
  summary: ['home', 'summary'] as const,
};

const STALE_MS = 30_000;

/** This week's sessions and practice time, and what the profile is missing. */
export function useHomeSummary() {
  return useQuery({
    queryKey: homeKeys.summary,
    queryFn: async () => (await loadHomeApi()).summary(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

/**
 * The candidate's main exam (the first in My exams), from the same cache as My exams.
 * Only asked for when Home shows live data.
 */
export function useMainExam(enabled: boolean) {
  return useQuery({
    queryKey: examsKeys.myExams,
    queryFn: async () => (await loadExamsApi()).listMyExams(),
    select: (exams) => exams.find((exam) => exam.isPrimary) ?? exams[0] ?? null,
    staleTime: STALE_MS,
    retry: 1,
    enabled,
  });
}
