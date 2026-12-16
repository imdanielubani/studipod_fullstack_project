'use client';

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect } from 'react';

import { notify } from '@/components/ui/toast';

import type { NotificationView } from '../api';
import { clearFeedUpTo, removeFromFeed, unreadAmong, type Feed } from '../lib/feed';
import { usePendingDeletes } from '../lib/pending-deletes';
import { notificationsApi, notificationsKeys, setUnread } from './use-notifications';

/** The row a notification is drawn in, so focus can go back to it after Undo. */
export const notificationRowSelector = (id: string) => `[data-notification-id="${CSS.escape(id)}"]`;

/** The "Notification deleted" toast with Undo for this notification. */
export const deletedToastId = (id: string) => `notification-deleted-${id}`;

/** Sends one delete, then takes the row out of the list for good (or brings it back). */
async function sendDelete(
  queryClient: QueryClient,
  id: string,
  onFailed: () => void,
  { keepalive = false }: { keepalive?: boolean } = {},
): Promise<void> {
  const { dispatch } = usePendingDeletes.getState();
  try {
    const api = await notificationsApi();
    await (keepalive ? api.remove(id, { keepalive }) : api.remove(id));
    const feed = queryClient.getQueryData<Feed>(notificationsKeys.feed);
    const unread = queryClient.getQueryData<number>(notificationsKeys.unread);
    const wasUnread = unreadAmong(feed, [id]);
    queryClient.setQueryData<Feed>(notificationsKeys.feed, (current) =>
      removeFromFeed(current, [id]),
    );
    if (unread !== undefined) setUnread(queryClient, unread - wasUnread);
    dispatch({ type: 'settle', id });
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.unread });
  } catch {
    dispatch({ type: 'settle', id });
    onFailed();
  }
}

type Translate = ReturnType<typeof useTranslations<'Notifications'>>;

/** The row came back because the delete failed. */
function showDeleteFailed(t: Translate, id: string): void {
  notify.error({
    id: `notification-delete-failed-${id}`,
    title: t('deleted.failedTitle'),
    description: t('deleted.failedBody'),
    dismissLabel: t('dismiss'),
  });
}

/**
 * Sends every delete still in its Undo time straight away, with `keepalive` so the request
 * outlives the page: the tab is closing, or hidden (it may be closed or frozen from there).
 * Their Undo toasts go, since Undo can no longer bring them back. Returns the ids sent.
 */
export function flushPendingDeletes(
  queryClient: QueryClient,
  onFailed: (id: string) => void,
): string[] {
  const { pending, dispatch } = usePendingDeletes.getState();
  const waiting = Object.keys(pending).filter((id) => pending[id] === 'waiting');
  for (const id of waiting) {
    // Marked as sending first, so the toast closing below doesn't send it a second time.
    dispatch({ type: 'send', id });
    void sendDelete(queryClient, id, () => onFailed(id), { keepalive: true });
    notify.dismiss(deletedToastId(id));
  }
  return waiting;
}

/**
 * Mounted once by the app frame: a delete is never lost when the tab closes (or is hidden)
 * during its Undo time. On `pagehide` and on `visibilitychange` to hidden, the waiting
 * deletes are sent at once (`flushPendingDeletes`).
 */
export function useFlushDeletesOnLeave(): void {
  const queryClient = useQueryClient();
  const t = useTranslations('Notifications');
  useEffect(() => {
    const flush = () => flushPendingDeletes(queryClient, (id) => showDeleteFailed(t, id));
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [queryClient, t]);
}

/**
 * Deletes one notification with a way back: the row folds away at once and an "Undo" toast
 * shows for about 5 seconds. Only when the toast goes (timed out or closed) is the delete
 * sent; Undo puts the row back and sends nothing. If the API refuses, the row comes back
 * with an error toast. Closing or hiding the tab sends it at once (`useFlushDeletesOnLeave`).
 * An unread one stops counting on the bell straight away (`useUnreadCount`).
 */
export function useDeleteNotification() {
  const queryClient = useQueryClient();
  const t = useTranslations('Notifications');

  return useCallback(
    (item: NotificationView) => {
      const { id } = item;
      const { dispatch } = usePendingDeletes.getState();
      dispatch({ type: 'hide', id });

      const send = () => {
        if (usePendingDeletes.getState().pending[id] !== 'waiting') return;
        dispatch({ type: 'send', id });
        void sendDelete(queryClient, id, () => showDeleteFailed(t, id));
      };
      const undo = () => {
        dispatch({ type: 'undo', id });
        // The row unfolds where it was; focus goes back to it from the toast.
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(notificationRowSelector(id))?.focus(),
        );
      };

      notify.success({
        id: deletedToastId(id),
        title: t('deleted.title'),
        icon: 'trash',
        dismissLabel: t('dismiss'),
        action: { label: t('deleted.undo'), onClick: undo },
        onClose: send,
      });
    },
    [queryClient, t],
  );
}

/**
 * "Clear all": deletes every notification created at or before `upTo` (the newest one on
 * screen when the popup opened), read and unread. The list empties at once and comes back
 * if the API refuses. No undo.
 */
export function useClearNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (upTo: string | undefined) =>
      (await notificationsApi()).clear(upTo ? { upTo } : {}),
    onMutate: async (upTo) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.feed });
      const feed = queryClient.getQueryData<Feed>(notificationsKeys.feed);
      const unread = queryClient.getQueryData<number>(notificationsKeys.unread);
      queryClient.setQueryData<Feed>(notificationsKeys.feed, (current) =>
        clearFeedUpTo(current, upTo),
      );
      if (unread !== undefined) setUnread(queryClient, 0);
      return { feed, unread };
    },
    onSuccess: ({ unreadCount }) => setUnread(queryClient, unreadCount),
    onError: (_error, _upTo, context) => {
      if (!context) return;
      queryClient.setQueryData(notificationsKeys.feed, context.feed);
      if (context.unread !== undefined) setUnread(queryClient, context.unread);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationsKeys.feed }),
        queryClient.invalidateQueries({ queryKey: notificationsKeys.unread }),
      ]);
    },
  });
}
