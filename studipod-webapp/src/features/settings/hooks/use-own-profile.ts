'use client';

import {
  QueryClientContext,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

import { homeKeys } from '@/features/dashboard/hooks/use-home';
import { partnersKeys } from '@/features/matching/hooks/use-partners';
import { messagesKeys } from '@/features/messaging/hooks/use-messages';
import {
  loadOnboardingApi,
  type AnswerFor,
  type OnboardingProgress,
} from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { sessionsKeys } from '@/features/sessions/hooks/use-sessions';

/**
 * The saved answers, photo and completion. Settings › Profile, Profile photo and Location keep
 * their values with the onboarding answers (`GET /onboarding`): the same query as onboarding
 * and Privacy, so one load serves them all.
 */
export function useOwnProgress(enabled = true) {
  return useQuery({
    queryKey: onboardingKeys.progress,
    queryFn: async () => (await loadOnboardingApi()).getProgress(),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** What else shows the changed part: refreshed after it is saved. */
export type ProfileChange = 'location' | 'profile' | 'photo';

/**
 * After a save: keep the server's progress, then refresh what shows it elsewhere. Home's
 * profile completion and Find partners always; a new timezone also moves free times and
 * sessions; a new photo also shows in Messages.
 */
export function applySaved(
  queryClient: QueryClient,
  progress: OnboardingProgress,
  change: ProfileChange,
): void {
  queryClient.setQueryData(onboardingKeys.progress, progress);
  void queryClient.invalidateQueries({ queryKey: homeKeys.summary });
  void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
  if (change === 'location') void queryClient.invalidateQueries({ queryKey: sessionsKeys.all });
  if (change === 'photo') void queryClient.invalidateQueries({ queryKey: messagesKeys.all });
}

type SavableStep = 'location' | 'profession' | 'study-style';

/**
 * Saves answers one after another (Profile can send two). Each saved one is kept at once, so
 * a later failure never hides an earlier success; the error then goes to the caller.
 */
export function useSaveAnswers(change: ProfileChange) {
  const queryClient = useQueryClient();
  return async (
    answers: readonly { [S in SavableStep]: { step: S; answer: AnswerFor<S> } }[SavableStep][],
  ): Promise<OnboardingProgress | null> => {
    const api = await loadOnboardingApi();
    let latest: OnboardingProgress | null = null;
    for (const { step, answer } of answers) {
      // A load on its way would put the old answers back over the new ones.
      await queryClient.cancelQueries({ queryKey: onboardingKeys.progress });
      latest = await api.saveStep(step, answer as never);
      applySaved(queryClient, latest, change);
    }
    return latest;
  };
}

const noop = () => undefined;

/**
 * The saved onboarding progress from the shared query, loaded once when nothing has yet.
 * Works without a query client too (tests and pages outside the app), where it reads as
 * nothing saved.
 */
export function useSharedProgress(): OnboardingProgress | undefined {
  const client = useContext(QueryClientContext);
  const subscribe = useCallback(
    (onChange: () => void) => client?.getQueryCache().subscribe(onChange) ?? noop,
    [client],
  );
  const progress = useSyncExternalStore(
    subscribe,
    () => client?.getQueryData<OnboardingProgress>(onboardingKeys.progress),
    () => undefined,
  );

  useEffect(() => {
    if (!client) return;
    void client.prefetchQuery({
      queryKey: onboardingKeys.progress,
      queryFn: async () => (await loadOnboardingApi()).getProgress(),
      staleTime: Number.POSITIVE_INFINITY,
    });
  }, [client]);

  return progress;
}

/** The signed-in candidate's photo and profile completion, for the shell and Settings menu. */
export function useOwnPhoto(): { photoUrl: string | null; completion: number | null } {
  const progress = useSharedProgress();
  return { photoUrl: progress?.photoUrl ?? null, completion: progress?.completion ?? null };
}
