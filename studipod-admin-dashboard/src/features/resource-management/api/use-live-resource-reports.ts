'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import { resourcesKeys, useResourcesSummary } from './queries';

/**
 * Resources with open reports, for the Reported resources sidebar badge. The summary
 * refreshes every minute; a new bell notice (a report or a new resource arrives as one)
 * refreshes it and the lists at once.
 */
export function useLiveResourceReports(enabled: boolean): number {
  const queryClient = useQueryClient();
  const summary = useResourcesSummary(enabled);

  useAdminRealtimeEvent(
    'admin-notifications:new',
    () => {
      void queryClient.invalidateQueries({ queryKey: resourcesKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: resourcesKeys.lists() });
    },
    enabled,
  );

  return enabled ? (summary.data?.openReports ?? 0) : 0;
}
