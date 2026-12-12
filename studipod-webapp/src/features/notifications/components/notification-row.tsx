'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';

import type { NotificationView } from '../api';
import { kindOf, safeHref } from '../lib/notification-kinds';
import { fullTime, timeAgo } from '../lib/notification-time';

type NotificationRowProps = {
  item: NotificationView;
  now: number;
  /** Opening a notification marks it read, then follows its link. */
  onOpen: (item: NotificationView) => void;
  density: 'panel' | 'page';
};

/**
 * One notification (design "Notifications Panel" rows and the inbox rows): the person (with
 * a small badge for the kind) or the kind's icon, the title, the details and "Category · time".
 * Unread rows are tinted with a dot. The whole row opens what it is about.
 *
 * Motion: the tint and the dot ease out over 150ms when it is read.
 */
export function NotificationRow({ item, now, onOpen, density }: NotificationRowProps) {
  const t = useTranslations('Notifications');
  const kind = kindOf(item.type);
  const time = timeAgo(item.createdAt, now, {
    now: t('time.now'),
    minutes: (count) => t('time.minutes', { count }),
    hours: (count) => t('time.hours', { count }),
    yesterday: t('time.yesterday'),
  });
  const avatarSize = density === 'page' ? 40 : 36;

  return (
    <li className="border-b border-line last:border-b-0">
      <Link
        href={safeHref(item.href) as Route}
        onClick={() => onOpen(item)}
        className={cn(
          'flex items-start gap-3 px-5 py-3 transition-colors duration-150 ease-out',
          'focus-visible:shadow-focus focus-visible:outline-none',
          item.isUnread ? 'bg-brand-soft hover:bg-info-bg' : 'bg-surface hover:bg-subtle',
          density === 'page' && 'md:py-4',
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
            {item.title}
            {item.isUnread ? <span className="sr-only">, {t('unread')}</span> : null}
          </span>
          {item.body ? (
            <span className="text-body-sm break-words text-fg-secondary">{item.body}</span>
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
    </li>
  );
}
