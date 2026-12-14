'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { partnersKeys } from '@/features/matching/hooks/use-partners';
import { loadOnboardingApi, type ExamDay } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';

/**
 * Saves the study days through the same answer the onboarding step uses, then keeps the new
 * answers and refreshes Find partners, whose "Match my schedule" filter reads these days.
 */
export function useSaveStudyDays() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (days: readonly ExamDay[]) =>
      (await loadOnboardingApi()).saveStep('exam-days', { days }),
    onSuccess: async (progress) => {
      queryClient.setQueryData(onboardingKeys.progress, progress);
      await queryClient.invalidateQueries({ queryKey: partnersKeys.all });
    },
  });
}
