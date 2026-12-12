'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import type { ModerationSummary } from './contract';
import { moderationKeys, useModerationSummary } from './queries';

/**
 * Open reports for the sidebar badge. The summary query refreshes every minute; the
 * /admin socket's moderation:summary event updates it at once and refreshes the queue
 * lists, so a new report shows without waiting.
 */
export function useLiveOpenReports(enabled: boolean): number {
  const queryClient = useQueryClient();
  const summary = useModerationSummary({ enabled });

  useAdminRealtimeEvent(
    'moderation:summary',
    ({ open }) => {
      queryClient.setQueryData<ModerationSummary>(moderationKeys.summary(), (current) =>
        current ? { ...current, open } : current,
      );
      void queryClient.invalidateQueries({ queryKey: [...moderationKeys.all, 'cases'] });
    },
    enabled,
  );

  return enabled ? (summary.data?.open ?? 0) : 0;
}
