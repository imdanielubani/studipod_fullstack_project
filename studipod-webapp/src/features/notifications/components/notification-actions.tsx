'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import {
  useMarkRead,
  useNotificationsRealtime,
  useUnreadNotifications,
} from '../hooks/use-notifications';
import { useNotificationsBadge } from '../lib/notifications-badge';

/**
 * Mounted once by the app frame: notification events from the socket move the bell's dot and
 * load the list again (without a socket, the bell checks every minute instead).
 */
export function NotificationsSync() {
  useNotificationsRealtime();
  const { data } = useUnreadNotifications();
  useEffect(() => {
    useNotificationsBadge.getState().setUnreadCount(data ?? null);
  }, [data]);
  return null;
}

/**
 * "Mark all as read": every notification, everywhere (other tabs hear about it too). Off
 * while nothing is unread. A toast confirms it, or explains that it didn't work.
 */
export function MarkAllReadButton({
  className,
  isPreview = false,
}: {
  className?: string;
  /** A design preview (`?preview=`): nothing to mark. */
  isPreview?: boolean;
}) {
  const t = useTranslations('Notifications');
  const unread = useUnreadNotifications();
  const markRead = useMarkRead();
  const hasUnread = !isPreview && (unread.data ?? 0) > 0;

  const markAll = () => {
    if (!hasUnread || markRead.isPending) return;
    markRead.mutate(undefined, {
      onSuccess: () =>
        notify.success({
          id: 'notifications-all-read',
          title: t('allReadTitle'),
          description: t('allReadBody'),
          dismissLabel: t('dismiss'),
        }),
      onError: () =>
        notify.error({
          id: 'notifications-read-failed',
          title: t('markReadFailedTitle'),
          description: t('markReadFailedBody'),
          dismissLabel: t('dismiss'),
        }),
    });
  };

  return (
    <button
      type="button"
      onClick={markAll}
      aria-disabled={!hasUnread}
      className={cn(
        'cursor-pointer rounded-sm font-medium whitespace-nowrap text-link hover:underline',
        'focus-visible:shadow-focus focus-visible:outline-none',
        'aria-disabled:cursor-default aria-disabled:text-fg-disabled aria-disabled:no-underline',
        className,
      )}
    >
      {t('markAllRead')}
    </button>
  );
}
