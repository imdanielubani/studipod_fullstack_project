'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  useQueryPrefetchOnIntent,
  type IntentHandlers,
} from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { canPrefetchData } from '@/features/app-shell/lib/route-prefetch';

import { groupOptions } from './use-groups';

/**
 * Group info loads the group (its members and their roles) once open. This starts that load
 * when a button that opens it is touched, hovered or focused, with the popup's own query
 * options. Nothing for a sample group chat (no group id).
 */
export function useGroupPrefetch(groupId: string | null | undefined): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      if (groupId && canPrefetchData()) void queryClient.prefetchQuery(groupOptions(groupId));
    },
    [groupId],
  );
  return useQueryPrefetchOnIntent(prefetch);
}
