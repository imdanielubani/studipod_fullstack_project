'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import type { GroupsSummary } from './contract';
import { groupsKeys, useGroupsSummary } from './queries';

/**
 * Open reports about study groups, for the Study groups sidebar badge. The summary query
 * refreshes every minute; the /admin socket's groups:summary event updates it at once and
 * refreshes the group lists, whose open report counts change too.
 */
export function useLiveGroupReports(enabled: boolean): number {
  const queryClient = useQueryClient();
  const summary = useGroupsSummary({ enabled });

  useAdminRealtimeEvent(
    'groups:summary',
    ({ openReports }) => {
      queryClient.setQueryData<GroupsSummary>(groupsKeys.summary(), { openReports });
      void queryClient.invalidateQueries({ queryKey: groupsKeys.lists() });
    },
    enabled,
  );

  return enabled ? (summary.data?.openReports ?? 0) : 0;
}
