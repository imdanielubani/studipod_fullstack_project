'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { useClearNotifications } from '../hooks/use-delete-notifications';
import {
  useMarkRead,
  useNotificationsFeed,
  useNotificationsRealtime,
  useUnreadCount,
} from '../hooks/use-notifications';
import { feedItems, newestCreatedAt } from '../lib/feed';
import { useNotificationsBadge } from '../lib/notifications-badge';
import { isPendingDelete, usePendingDeletes } from '../lib/pending-deletes';

/**
 * Mounted once by the app frame: notification events from the socket move the bell's dot and
 * load the list again (without a socket, the bell checks every minute instead).
 */
export function NotificationsSync() {
  useNotificationsRealtime();
  // Drops at once when an unread notification is deleted; back on Undo or a failure.
  const count = useUnreadCount();
  useEffect(() => {
    useNotificationsBadge.getState().setUnreadCount(count);
  }, [count]);
  return null;
}

/** The header's text buttons ("Mark all as read", "Clear all"): link blue, grey when off. */
const TEXT_BUTTON = cn(
  'cursor-pointer rounded-sm font-medium whitespace-nowrap text-link hover:underline',
  'focus-visible:shadow-focus focus-visible:outline-none',
  'aria-disabled:cursor-default aria-disabled:text-fg-disabled aria-disabled:no-underline',
);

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
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const hasUnread = !isPreview && (unread ?? 0) > 0;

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
      className={cn(TEXT_BUTTON, className)}
    >
      {t('markAllRead')}
    </button>
  );
}

/**
 * "Clear all": asks first in a popup, then deletes every notification, read and unread (other
 * tabs hear about it too). Only the ones on screen when the popup opened go: one that arrives
 * meanwhile stays. There is no undo; the empty state shows once they have gone. Off while there
 * is nothing to clear.
 */
export function ClearAllButton({
  className,
  isPreview = false,
}: {
  className?: string;
  /** A design preview (`?preview=`): nothing to clear. */
  isPreview?: boolean;
}) {
  const t = useTranslations('Notifications');
  // Reads the list the page already loads (no request of its own).
  const feed = useNotificationsFeed({ enabled: false });
  const pending = usePendingDeletes((state) => state.pending);
  const clear = useClearNotifications();
  // The newest notification on screen when the popup opened; null while it is closed.
  const [upTo, setUpTo] = useState<string | undefined | null>(null);
  const hasNotifications =
    !isPreview && feedItems(feed.data).some((item) => !isPendingDelete(pending, item.id));

  const ask = () => {
    if (!hasNotifications || clear.isPending) return;
    setUpTo(newestCreatedAt(feed.data));
  };
  const confirm = () => {
    if (upTo === null) return;
    setUpTo(null);
    clear.mutate(upTo, {
      onError: () =>
        notify.error({
          id: 'notifications-clear-failed',
          title: t('clear.failedTitle'),
          description: t('clear.failedBody'),
          dismissLabel: t('dismiss'),
        }),
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={ask}
        aria-disabled={!hasNotifications}
        aria-haspopup="dialog"
        className={cn(TEXT_BUTTON, className)}
      >
        {t('clearAll')}
      </button>
      <ClearAllDialog open={upTo !== null} onCancel={() => setUpTo(null)} onConfirm={confirm} />
    </>
  );
}

/**
 * "Clear all notifications?" (centred popup on every screen): Cancel takes focus, as the safe
 * choice; Clear all is red. Fades and grows in, and leaves the same way (the Dialog's motion).
 */
export function ClearAllDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('Notifications.clear');
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog open={open} labelledBy={titleId} describedBy={bodyId} onDismiss={onCancel} isAlert>
      <span
        aria-hidden
        className="grid size-11 animate-pop place-items-center rounded-full bg-danger-bg text-icon-danger motion-reduce:animate-fade-in"
      >
        <ShellIcon name="trash" size={22} />
      </span>
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          data-autofocus
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button variant="danger" size="md" onClick={onConfirm} className="max-md:h-12">
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
