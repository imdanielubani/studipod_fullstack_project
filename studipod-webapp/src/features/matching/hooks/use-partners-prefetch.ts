'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  useQueryPrefetchOnIntent,
  type IntentHandlers,
} from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { canPrefetchData } from '@/features/app-shell/lib/route-prefetch';

import {
  candidateProfileOptions,
  partnersListOptions,
  suggestableTimesOptions,
} from './use-partners';

/*
 * Find partners' popups (and My partners' and Requests' View profile) load once open. These start that load when the button that opens
 * them is touched, hovered or focused, with the popup's own query options.
 */

/** The profile popup: the candidate's full profile (nothing without an id). */
export function useCandidateProfilePrefetch(id: string | null): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      if (id && canPrefetchData()) void queryClient.prefetchQuery(candidateProfileOptions(id));
    },
    [id],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

/** The Connect popup: your study times to suggest to them. */
export function useSuggestableTimesPrefetch(id: string): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      if (canPrefetchData()) void queryClient.prefetchQuery(suggestableTimesOptions(id));
    },
    [id],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

function prefetchPartnersList(queryClient: QueryClient) {
  if (canPrefetchData()) void queryClient.prefetchQuery(partnersListOptions());
}

/** Popups that list your partners (New message, Invite partners). */
export function usePartnersListPrefetch(): IntentHandlers {
  return useQueryPrefetchOnIntent(prefetchPartnersList);
}
