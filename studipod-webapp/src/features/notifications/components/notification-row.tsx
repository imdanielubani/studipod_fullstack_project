'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { ActionMenu, type ActionMenuItem } from '@/features/messaging/components/action-menu';
import { useLongPress } from '@/features/messaging/hooks/use-long-press';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { useMediaQuery } from '@/hooks/use-media-query';
import { formatClocksInText } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';
import { TOUCH_SCREEN_QUERY } from '@/lib/utilities/focus';

import type { NotificationView } from '../api';
import { kindOf, safeHref } from '../lib/notification-kinds';
import { fullTime, timeAgo } from '../lib/notification-time';
import { formatDatesInText } from '@/lib/utilities/date-text';

type NotificationRowProps = {
  item: NotificationView;
  now: number;
  /** Opening a notification marks it read, then follows its link. */
  onOpen: (item: NotificationView) => void;
  density: 'panel' | 'page';
  /** Deletes it (with Undo); without it the row has no actions. */
  onDelete?: (item: NotificationView) => void;
  /** Deleted and waiting for Undo: folded away, out of reach of keyboards and screen readers. */
  isRemoved?: boolean;
};

type RowAction = 'delete';

/**
 * One notification (design "Notifications Panel" rows and the inbox rows): the person (with
 * a small badge for the kind) or the kind's icon, the title, the details and "Category · time".
 * Unread rows are tinted with a dot. The whole row opens what it is about.
 *
 * Its actions (Delete) sit behind a ⋯ at the end of the row: shown on hover or focus where
 * there is a mouse, always shown on touch screens, where a press and hold on the row opens
 * them too (as conversations do in Messages).
 *
 * Motion: the tint and the dot ease out over 150ms when it is read. A deleted row fades and
 * folds its height away over 200ms (and unfolds again on Undo); with reduced motion it just
 * goes.
 */
export function NotificationRow({
  item,
  now,
  onOpen,
  density,
  onDelete,
  isRemoved = false,
}: NotificationRowProps) {
  const t = useTranslations('Notifications');
  const isTouch = useMediaQuery(TOUCH_SCREEN_QUERY);
  const [isHeld, setIsHeld] = useState(false);
  const hold = useLongPress(onDelete && isTouch ? () => setIsHeld(true) : undefined);
  const kind = kindOf(item.type);
  const time = timeAgo(item.createdAt, now, {
    now: t('time.now'),
    minutes: (count) => t('time.minutes', { count }),
    hours: (count) => t('time.hours', { count }),
    yesterday: t('time.yesterday'),
  });
  const avatarSize = density === 'page' ? 40 : 36;

  const actions: readonly ActionMenuItem<RowAction>[] = [
    { id: 'delete', label: t('actions.delete'), icon: 'trash', isDanger: true },
  ];

  return (
    <li
      aria-hidden={isRemoved || undefined}
      inert={isRemoved}
      data-removed={isRemoved || undefined}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-200 ease-out last:*:border-b-0',
        'motion-reduce:transition-none',
        isRemoved ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100',
      )}
    >
      <div className="group/row relative min-h-0 overflow-hidden border-b border-line">
        <Link
          href={safeHref(item.href) as Route}
          onClick={() => onOpen(item)}
          {...hold.handlers}
          data-notification-id={item.id}
          className={cn(
            'flex items-start gap-3 px-5 py-3 transition-colors duration-150 ease-out',
            'focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)] focus-visible:outline-none',
            item.isUnread ? 'bg-brand-soft hover:bg-info-bg' : 'bg-surface hover:bg-subtle',
            density === 'page' && 'md:py-4',
            onDelete && 'pr-12',
            // A held row shows its actions: no text selection or the browser's link menu.
            hold.isEnabled && 'select-none [-webkit-touch-callout:none]',
          )}
        >
          {item.actor ? (
            <span className="relative shrink-0">
              <Avatar
                initials={item.actor.initials}
                photoUrl={item.actor.avatarUrl}
                tone={toneFor(item.actor.id)}
                size={avatarSize}
              />
              <span
                aria-hidden
                className={cn(
                  'absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full border-2 border-surface',
                  kind.tile,
                )}
              >
                <ShellIcon name={kind.icon} size={10} className={kind.tint} />
              </span>
            </span>
          ) : (
            <span
              aria-hidden
              className={cn(
                'grid shrink-0 place-items-center rounded-full',
                density === 'page' ? 'size-10' : 'size-9',
                kind.tile,
              )}
            >
              <ShellIcon name={kind.icon} size={18} className={kind.tint} />
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-body-sm font-medium break-words text-fg">
              {formatDatesInText(formatClocksInText(item.title))}
              {item.isUnread ? <span className="sr-only">, {t('unread')}</span> : null}
            </span>
            {item.body ? (
              <span className="text-body-sm break-words text-fg-secondary">
                {formatDatesInText(formatClocksInText(item.body))}
              </span>
            ) : null}
            <span className="text-caption text-fg-tertiary">
              {t(`categories.${kind.category}`)} ·{' '}
              <time dateTime={item.createdAt} title={fullTime(item.createdAt)}>
                {time}
              </time>
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              'mt-1.5 size-2 shrink-0 rounded-full bg-action-primary transition-opacity duration-150 ease-out',
              item.isUnread ? 'opacity-100' : 'opacity-0',
            )}
          />
        </Link>
        {onDelete ? (
          <div className="absolute top-2 right-2">
            <ActionMenu
              label={t('actions.label', { title: item.title })}
              title={item.title}
              items={actions}
              onSelect={() => onDelete(item)}
              isPopupOpen={isHeld}
              onPopupOpenChange={setIsHeld}
              triggerClassName={cn(
                'size-8 rounded-full hover:bg-subtle pointer-coarse:size-10',
                'transition-opacity duration-150 ease-out motion-reduce:transition-none',
                'pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100',
                'pointer-fine:group-focus-within/row:opacity-100 pointer-fine:aria-expanded:opacity-100',
              )}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}
