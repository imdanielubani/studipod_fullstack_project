'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { settingsHref } from '@/features/settings/lib/sections';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { useBrowserPush } from '../hooks/use-browser-push';
import { usePreferences, useUnreadNotifications } from '../hooks/use-notifications';
import { ClearAllButton, MarkAllReadButton } from './notification-actions';
import type { NotificationsPreview } from '../lib/preview';
import { NotificationsList } from './notifications-list';
import { pushViewOf } from './push-channel';

/** "How you’re notified" sits beside the list from 1280px. */
const WIDE = '(min-width: 1280px)';

/**
 * `/notifications` (design 22 "Notifications"): the bell's full list. Phones: full width
 * under the Back bar, with the filters scrolling sideways. Tablet and desktop: a card under
 * the title, and on wide screens "How you’re notified" beside it. The header has "Mark all as
 * read" and "Clear all" (which asks first).
 */
export function NotificationsPage({ preview = 'default' }: { preview?: NotificationsPreview }) {
  const t = useTranslations('Notifications');
  const unread = useUnreadNotifications();
  const count = preview === 'default' ? (unread.data ?? 0) : 0;
  const isWide = useMediaQuery(WIDE);

  return (
    <section
      aria-labelledby="notifications-title"
      className="flex animate-fade-in flex-col md:gap-5"
    >
      <header className="flex flex-col gap-2 px-4 pt-3 pb-1 max-md:bg-surface md:flex-row md:items-end md:gap-4 md:p-0">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1
            id="notifications-title"
            className="sr-only md:not-sr-only md:text-h1 md:font-bold md:text-fg"
          >
            {t('title')}
          </h1>
          <p className="text-body-sm text-fg-secondary md:text-body-md">
            {t('summary', { count })}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 md:justify-end">
          <div className="flex items-center gap-4">
            <MarkAllReadButton className="text-body-sm" isPreview={preview !== 'default'} />
            <ClearAllButton className="text-body-sm" isPreview={preview !== 'default'} />
          </div>
          <Link
            href={settingsHref('notifications')}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'md' }),
              'gap-1.5 bg-surface',
            )}
          >
            <ShellIcon name="settings" size={16} />
            {t('settings')}
          </Link>
        </div>
      </header>

      <div className="flex items-start gap-6">
        <div className="flex min-w-0 flex-1 flex-col bg-surface pt-2 max-md:min-h-[calc(100dvh-140px)] md:overflow-hidden md:rounded-xl md:border md:border-line md:pt-1">
          <NotificationsList variant="page" preview={preview} />
        </div>
        {isWide ? <HowNotified /> : null}
      </div>
    </section>
  );
}

/** "How you’re notified" (wide screens): the channels at a glance, with a way to change them. */
function HowNotified() {
  const t = useTranslations('Notifications.HowNotified');
  const tp = useTranslations('Notifications.Preferences');
  const preferences = usePreferences();
  const push = useBrowserPush();
  const view = preferences.data ? pushViewOf(preferences.data, push.state) : 'checking';

  const rows = [
    { icon: 'bell' as const, label: t('inApp'), value: t('on'), tone: 'text-fg-secondary' },
    { icon: 'mail' as const, label: t('email'), value: t('emailValue'), tone: 'text-fg-secondary' },
    {
      icon: 'video' as const,
      label: t('push'),
      value: tp(`pushState.${view}`),
      tone:
        view === 'on'
          ? 'text-success-fg'
          : view === 'checking'
            ? 'text-fg-tertiary'
            : 'text-warning-fg',
    },
  ];

  return (
    <aside
      aria-labelledby="how-notified-title"
      className="sticky top-0 flex w-[300px] shrink-0 animate-enter flex-col gap-3 rounded-xl border border-line bg-surface p-5"
    >
      <h2 id="how-notified-title" className="text-h4 font-semibold text-fg">
        {t('title')}
      </h2>
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.label} className="flex items-start gap-2.5">
            <ShellIcon name={row.icon} size={16} className="mt-0.5 text-icon-brand" />
            <span className="flex flex-col">
              <span className="text-body-sm font-medium text-fg">{row.label}</span>
              <span className={cn('text-caption', row.tone)}>{row.value}</span>
            </span>
          </li>
        ))}
      </ul>
      {view === 'off' ? (
        <Link
          href={settingsHref('notifications')}
          className={cn(buttonVariants({ size: 'md' }), 'w-full gap-1.5')}
        >
          <ShellIcon name="bell" size={16} />
          {t('turnOnPush')}
        </Link>
      ) : null}
      <Link
        href={settingsHref('notifications')}
        className="self-start rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('settingsLink')}
      </Link>
    </aside>
  );
}
