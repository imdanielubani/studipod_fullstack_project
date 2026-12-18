'use client';

import { PrefetchLink } from './prefetch-link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { NotificationsPanel } from '@/features/notifications/components/notifications-panel';
import { cn } from '@/lib/utilities/cn';

import { useDropdown } from '../hooks/use-dropdown';
import { SHELL_ROUTES } from '../lib/navigation';
import { reloadApp } from '../lib/pull-to-refresh';
import type { ShellData } from '../lib/shell-data';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';
import { UserMenu } from './user-menu';

const ICON_BUTTON = cn(
  'relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface text-icon-strong',
  'transition-colors duration-150 ease-out hover:bg-subtle aria-expanded:bg-subtle',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

/** Rose unread dot with a white ring, on the top-right of a 40px icon button. */
function UnreadDot() {
  return (
    <span
      aria-hidden
      className="absolute top-[7px] right-[6px] size-[9px] rounded-full border-2 border-surface bg-brand-accent"
    />
  );
}

type TopBarProps = {
  data: ShellData;
  onOpenSearch: () => void;
  onLogOut: () => void;
};

/**
 * Top bar for tablet and desktop (design "Top Bar", 64px): the search field that opens the
 * ⌘K palette, Refresh, Messages, the notifications bell and the user menu.
 */
export function TopBar({ data, onOpenSearch, onLogOut }: TopBarProps) {
  const t = useTranslations('Shell');
  const {
    isOpen: isBellOpen,
    toggle: toggleBell,
    close: closeBell,
    triggerRef: bellTriggerRef,
    panelRef: bellPanelRef,
    panelId: bellPanelId,
  } = useDropdown();
  const {
    isOpen: isAccountOpen,
    toggle: toggleAccount,
    close: closeAccount,
    triggerRef: accountTriggerRef,
    panelRef: accountPanelRef,
    panelId: accountPanelId,
  } = useDropdown();
  const hasUnreadMessages = data.counts.unreadMessages > 0;

  return (
    // Same side padding as the page below, so search lines up with the content's left edge
    // and the avatar with its right edge, whatever the sidebar's width.
    <header className="hidden h-16 shrink-0 bg-canvas md:flex md:px-6 lg:px-8">
      <div className="flex w-full items-center gap-4">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-keyshortcuts="Meta+K Control+K"
          className={cn(
            'flex h-10 w-[360px] max-w-full min-w-0 cursor-text items-center gap-2 rounded-md border border-line bg-surface px-3 text-left',
            'transition-colors duration-150 ease-out hover:border-line-strong',
            'focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none',
          )}
        >
          <ShellIcon name="search" size={18} className="text-icon" />
          <span className="flex-1 truncate text-body-md text-fg-tertiary">
            {t('Search.placeholder')}
          </span>
          <kbd className="rounded-xs border border-line px-1.5 py-px font-sans text-caption font-medium text-fg-tertiary">
            {t('Search.shortcut')}
          </kbd>
        </button>

        <span className="flex-1" />

        <RefreshButton />

        <PrefetchLink
          href={SHELL_ROUTES.messages}
          aria-label={
            hasUnreadMessages
              ? t('TopBar.messagesUnread', { count: data.counts.unreadMessages })
              : t('TopBar.messages')
          }
          className={ICON_BUTTON}
        >
          <ShellIcon name="message" size={20} />
          {hasUnreadMessages ? <UnreadDot /> : null}
        </PrefetchLink>

        <div className="relative">
          <button
            ref={bellTriggerRef}
            type="button"
            onClick={toggleBell}
            aria-haspopup="dialog"
            aria-expanded={isBellOpen}
            aria-controls={isBellOpen ? bellPanelId : undefined}
            aria-label={
              data.hasUnreadNotifications
                ? t('TopBar.notificationsUnread')
                : t('TopBar.notifications')
            }
            className={ICON_BUTTON}
          >
            <ShellIcon name="bell" size={20} />
            {data.hasUnreadNotifications ? <UnreadDot /> : null}
          </button>
          {isBellOpen ? (
            <div
              ref={bellPanelRef}
              id={bellPanelId}
              role="dialog"
              aria-label={t('Notifications.title')}
              className="absolute top-[calc(100%+8px)] right-0 z-40 flex max-h-[min(596px,calc(100dvh-80px))] w-[400px] origin-top-right animate-in flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-md ease-out animation-duration-150 zoom-in-96"
            >
              <NotificationsPanel onClose={closeBell} />
            </div>
          ) : null}
        </div>

        <span aria-hidden className="h-7 w-px shrink-0 bg-line" />

        <div className="relative">
          <button
            ref={accountTriggerRef}
            data-account-trigger
            type="button"
            onClick={toggleAccount}
            aria-expanded={isAccountOpen}
            aria-haspopup="menu"
            aria-controls={isAccountOpen ? accountPanelId : undefined}
            aria-label={
              data.user ? t('Account.open', { name: data.user.name }) : t('Account.menuLabel')
            }
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-full text-left lg:rounded-md lg:py-0.5 lg:pr-1',
              'focus-visible:shadow-focus focus-visible:outline-none',
            )}
          >
            <Avatar initials={data.user?.initials} photoUrl={data.user?.photoUrl} size={36} />
            {/* Laptops and desktops show the name and email; tablets only the avatar. */}
            <span className="hidden items-center gap-3 lg:flex">
              <span className="flex max-w-[180px] min-w-0 flex-col">
                <span className="truncate text-body-sm font-medium text-fg">{data.user?.name}</span>
                <span className="truncate text-caption text-fg-tertiary">{data.user?.email}</span>
              </span>
              <ShellIcon
                name="chev"
                size={16}
                className={cn(
                  'text-icon transition-transform duration-200 ease-out',
                  isAccountOpen && 'rotate-180',
                )}
              />
            </span>
          </button>
          {isAccountOpen ? (
            <UserMenu
              id={accountPanelId}
              data={data}
              panelRef={accountPanelRef}
              onClose={closeAccount}
              onLogOut={onLogOut}
            />
          ) : null}
        </div>
      </div>
    </header>
  );
}

/**
 * Reloads the page, for laptops and desktops (and the installed app, which has no browser
 * reload button). The arrow spins until the page unloads; the reload then shows the app
 * icon while the session is restored. F5 and Ctrl+R do the same.
 */
function RefreshButton() {
  const t = useTranslations('Shell.TopBar');
  const [isRefreshing, setIsRefreshing] = useState(false);
  return (
    <button
      type="button"
      title={t('refresh')}
      aria-label={isRefreshing ? t('refreshing') : t('refresh')}
      aria-keyshortcuts="F5 Control+R Meta+R"
      disabled={isRefreshing}
      onClick={() => {
        setIsRefreshing(true);
        // One frame so the spinning arrow is on screen before the page unloads.
        window.requestAnimationFrame(() => reloadApp());
      }}
      className={cn(ICON_BUTTON, 'disabled:cursor-default')}
    >
      <span
        className={cn(
          'grid place-items-center',
          isRefreshing && 'animate-spin [animation-duration:0.8s] motion-reduce:animate-none',
        )}
      >
        <ShellIcon name="refresh" size={20} />
      </span>
    </button>
  );
}
