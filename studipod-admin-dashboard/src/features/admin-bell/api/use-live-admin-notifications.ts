'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type {
  AdminNotification,
  NotificationKind,
  NotificationSeverity,
} from '@/components/layout/notifications';
import { useAdminRealtimeEvent } from '@/services/realtime/use-admin-realtime';

import type { BellNotice, BellPage } from './contract';
import { loadAdminBellApi } from './index';

export const adminBellKeys = { list: ['admin-bell', 'list'] as const };

/** The bell refreshes every minute when the socket isn't available. */
const BELL_REFRESH_MS = 60_000;

const KINDS: Record<string, { kind: NotificationKind; severity: NotificationSeverity }> = {
  'resource.added': { kind: 'resource', severity: 'info' },
  'resource.reported': { kind: 'report', severity: 'warning' },
  'support.ticket_created': { kind: 'ticket', severity: 'info' },
  'support.ticket_assigned': { kind: 'ticket', severity: 'info' },
  'moderation.report': { kind: 'report', severity: 'danger' },
  'moderation.block': { kind: 'access', severity: 'warning' },
  'groups.report': { kind: 'group', severity: 'warning' },
  'feed.report': { kind: 'feed', severity: 'warning' },
  // Both open /billing/transactions/<paymentId> (the link comes with the notice).
  'billing.payment_failed': { kind: 'payment', severity: 'danger' },
  'billing.refunded': { kind: 'payment', severity: 'info' },
};
const FALLBACK = { kind: 'users', severity: 'info' } as const;

/** Only console addresses open from the bell; anything else shows without a link. */
const safeLink = (link: string | null) =>
  link && link.startsWith('/') && !link.startsWith('//') ? link : undefined;

export function toAdminNotification(notice: BellNotice): AdminNotification {
  const { kind, severity } = KINDS[notice.type] ?? FALLBACK;
  return {
    id: notice.id,
    kind,
    severity,
    title: notice.title,
    description: notice.body,
    createdAt: notice.createdAt,
    isRead: notice.readAt !== null,
    href: safeLink(notice.link),
  };
}

export type LiveAdminNotifications = {
  items: ReadonlyArray<AdminNotification>;
  unreadCount: number;
  markRead: (id: string) => void;
  markAllRead: () => void;
};

/**
 * The header bell for the signed-in administrator: their latest notices from the API, kept
 * live by the /admin socket (a new notice reloads the list; reading in another tab updates
 * it too). Opening a notice or "Mark all as read" is saved straight away and shown at once.
 */
export function useLiveAdminNotifications(enabled: boolean): LiveAdminNotifications {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: adminBellKeys.list,
    queryFn: async () => (await loadAdminBellApi()).list(),
    enabled,
    refetchInterval: BELL_REFRESH_MS,
  });

  const refresh = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: adminBellKeys.list }),
    [queryClient],
  );
  useAdminRealtimeEvent('admin-notifications:new', refresh, enabled);
  useAdminRealtimeEvent('admin-notifications:read', refresh, enabled);

  const setRead = useCallback(
    (id: string | null) =>
      queryClient.setQueryData<BellPage>(adminBellKeys.list, (page) => {
        if (!page) return page;
        const now = new Date().toISOString();
        const items = page.items.map((item) =>
          item.readAt || (id !== null && item.id !== id) ? item : { ...item, readAt: now },
        );
        // The server counts every unread notice, not only the ones loaded here.
        const wasUnread = page.items.some((item) => item.id === id && !item.readAt);
        const unreadCount = id === null ? 0 : Math.max(0, page.unreadCount - (wasUnread ? 1 : 0));
        return { ...page, items, unreadCount };
      }),
    [queryClient],
  );

  const read = useMutation({
    mutationFn: async (id: string | null) => {
      const api = await loadAdminBellApi();
      return id === null ? api.markAllRead() : api.markRead(id);
    },
    onMutate: (id) => setRead(id),
    // Whatever happened, the server's list is the truth.
    onSettled: refresh,
  });
  const { mutate } = read;

  const items = useMemo(
    () => (enabled ? (query.data?.items ?? []).map(toAdminNotification) : []),
    [enabled, query.data],
  );
  const markRead = useCallback(
    (id: string) => {
      const notice = query.data?.items.find((item) => item.id === id);
      if (notice && !notice.readAt) mutate(id);
    },
    [mutate, query.data],
  );
  const markAllRead = useCallback(() => mutate(null), [mutate]);

  return {
    items,
    unreadCount: enabled ? (query.data?.unreadCount ?? 0) : 0,
    markRead,
    markAllRead,
  };
}
