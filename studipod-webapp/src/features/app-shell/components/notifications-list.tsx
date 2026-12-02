'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';

import { useNotificationState } from '../lib/notification-state';
import type { NotificationKind, ShellNotification } from '../lib/shell-data';
import { ShellIcon, type ShellIconName } from './shell-icon';

const KIND_STYLE: Record<NotificationKind, { icon: ShellIconName; tile: string; tint: string }> = {
  message: { icon: 'message', tile: 'bg-success-bg', tint: 'text-icon-success' },
  group: { icon: 'groups', tile: 'bg-neutral-bg', tint: 'text-icon-strong' },
  invite: { icon: 'groups', tile: 'bg-neutral-bg', tint: 'text-icon-strong' },
  request: { icon: 'user', tile: 'bg-brand-soft', tint: 'text-icon-brand' },
  reminder: { icon: 'clock', tile: 'bg-warning-bg', tint: 'text-icon-warning' },
};

export type NotificationFilter = 'all' | 'unread' | 'requests';
const FILTERS: readonly NotificationFilter[] = ['all', 'unread', 'requests'];

type NotificationsListProps = {
  notifications: readonly ShellNotification[];
  /** Panel footer link; the phone page has no footer. */
  footer?: React.ReactNode;
  /** Shown above the tabs on the desktop panel. */
  header?: (actions: { markAllRead: () => void; hasUnread: boolean }) => React.ReactNode;
  className?: string;
};

/**
 * Notifications (design "Notifications Panel"): All / Unread / Requests tabs over rows
 * tinted blue with a dot while unread. Booking requests can be answered in place. Used in
 * the bell dropdown (tablet, desktop) and as the phone page.
 *
 * Motion: the tab underline and row tints ease over 150ms; answered requests fade out.
 */
export function NotificationsList({
  notifications,
  footer,
  header,
  className,
}: NotificationsListProps) {
  const t = useTranslations('Shell.Notifications');
  const tabsId = useId();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const { readIds, answeredIds, markRead, answer: answerRequest } = useNotificationState();
  const tablistRef = useRef<HTMLDivElement>(null);

  const rows = notifications
    .filter((item) => !answeredIds.has(item.id))
    .map((item) => ({ ...item, isUnread: item.isUnread && !readIds.has(item.id) }));
  const unreadCount = rows.filter((item) => item.isUnread).length;
  const visible = rows.filter((item) => {
    if (filter === 'unread') return item.isUnread;
    if (filter === 'requests') return item.kind === 'request';
    return true;
  });

  const markAllRead = () => markRead(notifications.map((item) => item.id));
  // The answered row leaves the list: keep keyboard focus in the panel, on the current tab.
  const answer = (id: string) => {
    answerRequest(id);
    tablistRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = FILTERS.indexOf(filter);
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = FILTERS[(index + step + FILTERS.length) % FILTERS.length] ?? 'all';
    setFilter(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-filter="${next}"]`)?.focus();
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {header?.({ markAllRead, hasUnread: unreadCount > 0 })}
      <div
        ref={tablistRef}
        role="tablist"
        aria-label={t('filtersLabel')}
        onKeyDown={onTabKeyDown}
        className="flex shrink-0 gap-5 border-b border-line px-5"
      >
        {FILTERS.map((value) => {
          const isSelected = value === filter;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              id={`${tabsId}-${value}`}
              data-filter={value}
              aria-selected={isSelected}
              aria-controls={`${tabsId}-panel`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setFilter(value)}
              className="group/tab flex cursor-pointer flex-col items-center gap-2 rounded-sm pt-0 focus-visible:shadow-focus focus-visible:outline-none"
            >
              <span
                className={cn(
                  'text-body-md font-medium transition-colors duration-150 ease-out',
                  isSelected ? 'text-link' : 'text-fg-secondary group-hover/tab:text-fg',
                )}
              >
                {value === 'unread' ? t('tabs.unread', { count: unreadCount }) : t(`tabs.${value}`)}
              </span>
              <span
                aria-hidden
                className={cn(
                  'h-0.5 w-full origin-center bg-action-primary transition-transform duration-200 ease-out',
                  isSelected ? 'scale-x-100' : 'scale-x-0',
                )}
              />
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${tabsId}-panel`}
        aria-labelledby={`${tabsId}-${filter}`}
        className="min-h-0 flex-auto overflow-y-auto overscroll-contain"
      >
        <ul>
          {visible.length === 0 ? (
            <li className="animate-fade-in px-5 py-10 text-center text-body-sm text-fg-tertiary">
              {t(`empty.${filter}`)}
            </li>
          ) : (
            visible.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                onAnswer={() => answer(item.id)}
                acceptLabel={t('accept')}
                declineLabel={t('decline')}
                unreadLabel={t('unread')}
              />
            ))
          )}
        </ul>
      </div>
      {footer}
    </div>
  );
}

type NotificationRowProps = {
  item: ShellNotification;
  onAnswer: () => void;
  acceptLabel: string;
  declineLabel: string;
  unreadLabel: string;
};

function NotificationRow({
  item,
  onAnswer,
  acceptLabel,
  declineLabel,
  unreadLabel,
}: NotificationRowProps) {
  const style = KIND_STYLE[item.kind];
  return (
    <li
      className={cn(
        'flex items-start gap-3 border-b border-line px-5 py-3 transition-colors duration-150 ease-out',
        item.isUnread ? 'bg-brand-soft' : 'bg-surface',
      )}
    >
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', style.tile)}>
        <ShellIcon name={style.icon} size={18} className={style.tint} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-sm font-medium text-fg">
          {item.title}
          {item.isUnread ? <span className="sr-only">, {unreadLabel}</span> : null}
        </p>
        <p className="text-body-sm text-fg-secondary">{item.body}</p>
        <p className="text-caption text-fg-tertiary">{item.time}</p>
        {item.kind === 'request' ? (
          <div className="flex gap-2 pt-1.5">
            <Button size="sm" onClick={onAnswer}>
              {acceptLabel}
            </Button>
            <Button size="sm" variant="secondary" onClick={onAnswer}>
              {declineLabel}
            </Button>
          </div>
        ) : null}
      </div>
      <span
        aria-hidden
        className={cn(
          'mt-1 size-2 shrink-0 rounded-full bg-action-primary transition-opacity duration-150 ease-out',
          item.isUnread ? 'opacity-100' : 'opacity-0',
        )}
      />
    </li>
  );
}
