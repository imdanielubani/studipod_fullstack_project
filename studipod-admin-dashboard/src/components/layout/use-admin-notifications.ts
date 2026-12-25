'use client';

import { useCallback, useState } from 'react';

import type { AdminNotification } from './notifications';

/**
 * A local bell for an AppShell rendered on its own (tests, stories). The signed-in console
 * passes the live bell from `useLiveAdminNotifications` (features/admin-bell) instead.
 */
export function useAdminNotifications() {
  const [items, setItems] = useState<ReadonlyArray<AdminNotification>>([]);

  const markRead = useCallback((id: string) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, isRead: true } : item)),
    );
  }, []);

  const markAllRead = useCallback(() => {
    setItems((current) => current.map((item) => ({ ...item, isRead: true })));
  }, []);

  return { items, markRead, markAllRead };
}
