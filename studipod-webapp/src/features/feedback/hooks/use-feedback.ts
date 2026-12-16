'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { sessionsKeys } from '@/features/sessions/hooks/use-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { isApiError } from '@/lib/api/api-error';

import { loadFeedbackApi, type FeedbackInput, type FeedbackState } from '../api';

export const feedbackKeys = {
  all: ['feedback'] as const,
  session: (sessionId: string) => ['feedback', sessionId] as const,
};

/** Retries a failed load once, unless the API said no (a 4xx won't change on retry). */
function retryOnce(failures: number, error: unknown): boolean {
  if (isApiError(error) && !error.isRetryable) return false;
  return failures < 1;
}

/** Your feedback on one session: whether you can give it, and what you gave. */
export function useFeedbackQuery(sessionId: string) {
  return useQuery({
    queryKey: feedbackKeys.session(sessionId),
    queryFn: async () => (await loadFeedbackApi()).get(sessionId),
    retry: retryOnce,
  });
}

export type SaveFeedback = { mode: 'give' | 'edit'; input: FeedbackInput };

/**
 * Gives feedback (POST) or changes it (PUT). The answer replaces the page's copy, History
 * shows the rating straight away, and the session lists load again from the API.
 */
export function useSaveFeedback(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ mode, input }: SaveFeedback): Promise<FeedbackState> => {
      const api = await loadFeedbackApi();
      return mode === 'give' ? api.give(sessionId, input) : api.edit(sessionId, input);
    },
    onSuccess: (state) => {
      queryClient.setQueryData(feedbackKeys.session(sessionId), state);
      if (state.feedback) {
        useSessionsStore
          .getState()
          .setFeedback(sessionId, { status: 'given', rating: state.feedback.rating });
      }
      void queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
    },
  });
}
