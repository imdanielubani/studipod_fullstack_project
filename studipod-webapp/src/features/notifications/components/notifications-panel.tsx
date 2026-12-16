'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { ClearAllButton, MarkAllReadButton } from './notification-actions';
import { NotificationsList } from './notifications-list';

/**
 * Inside the bell's dropdown (tablet and desktop, design "Notifications Panel"): the title
 * with "Mark all as read" and "Clear all" (which asks first, as on the Notifications page),
 * All / Unread / Requests, and "View all notifications". Phones have no panel: the bell opens
 * the Notifications page, which has both too.
 */
export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Notifications');
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-4 px-5 py-4">
        <h2 className="text-h4 font-semibold whitespace-nowrap text-fg">{t('title')}</h2>
        <div className="flex items-center gap-3">
          <MarkAllReadButton className="text-caption" />
          <ClearAllButton className="text-caption" />
        </div>
      </div>
      <NotificationsList variant="panel" onOpened={onClose} className="flex-auto" />
      <Link
        href={SHELL_ROUTES.notifications}
        onClick={onClose}
        className="shrink-0 border-t border-line px-5 py-3 text-center text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('viewAll')}
      </Link>
    </>
  );
}
