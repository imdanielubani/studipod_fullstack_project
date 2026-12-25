'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import type { SupportSummary } from './contract';
import { supportKeys, useSupportSummary } from './queries';

/**
 * Tickets waiting for a first reply, for the Support sidebar badge. The summary query
 * refreshes every minute; the /admin socket's support:summary event updates the badge at
 * once (a new ticket, a reply, an assignment) and reloads the summary and the ticket lists.
 */
export function useLiveSupportSummary(enabled: boolean): number {
  const queryClient = useQueryClient();
  const summary = useSupportSummary(enabled);

  useAdminRealtimeEvent(
    'support:summary',
    ({ waitingFirstReply }) => {
      queryClient.setQueryData<SupportSummary>(supportKeys.summary(), (current) =>
        current ? { ...current, waitingFirstReply } : current,
      );
      void queryClient.invalidateQueries({ queryKey: supportKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: supportKeys.lists() });
    },
    enabled,
  );

  return enabled ? (summary.data?.waitingFirstReply ?? 0) : 0;
}
