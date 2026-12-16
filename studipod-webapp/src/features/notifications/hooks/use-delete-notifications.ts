'use client';

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { notify } from '@/components/ui/toast';

import type { NotificationView } from '../api';
import { clearFeedUpTo, removeFromFeed, unreadAmong, type Feed } from '../lib/feed';
import { usePendingDeletes } from '../lib/pending-deletes';
import { notificationsApi, notificationsKeys, setUnread } from './use-notifications';

/** The row a notification is drawn in, so focus can go back to it after Undo. */
export const notificationRowSelector = (id: string) => `[data-notification-id="${CSS.escape(id)}"]`;

/** Sends one delete, then takes the row out of the list for good (or brings it back). */
async function sendDelete(
  queryClient: QueryClient,
  id: string,
  onFailed: () => void,
): Promise<void> {
  const { dispatch } = usePendingDeletes.getState();
  try {
    await (await notificationsApi()).remove(id);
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

/**
 * Deletes one notification with a way back: the row folds away at once and an "Undo" toast
 * shows for about 5 seconds. Only when the toast goes (timed out or closed) is the delete
 * sent; Undo puts the row back and sends nothing. If the API refuses, the row comes back
 * with an error toast.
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
        void sendDelete(queryClient, id, () =>
          notify.error({
            id: `notification-delete-failed-${id}`,
            title: t('deleted.failedTitle'),
            description: t('deleted.failedBody'),
            dismissLabel: t('dismiss'),
          }),
        );
      };
      const undo = () => {
        dispatch({ type: 'undo', id });
        // The row unfolds where it was; focus goes back to it from the toast.
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(notificationRowSelector(id))?.focus(),
        );
      };

      notify.success({
        id: `notification-deleted-${id}`,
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
