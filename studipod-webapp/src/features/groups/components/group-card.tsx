'use client';

import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { Pill } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';

import type { GroupSummary } from '../api';
import { CARD, GroupAvatar, RoleBadge } from './group-bits';

export function groupHref(id: string): Route {
  return `${SHELL_ROUTES.groups}/${encodeURIComponent(id)}` as Route;
}

type GroupCardProps = {
  group: GroupSummary;
  /** Under the details: Invited by …, or nothing. */
  note?: ReactNode;
  /** Buttons at the foot of the card (Join, Accept and Decline). */
  actions?: ReactNode;
};

/**
 * A group in a list: its initials, name (which opens its page), exam and who can join, how
 * many of the 50 places are taken, your role, and Full or Suspended when they apply.
 */
export function GroupCard({ group, note, actions }: GroupCardProps) {
  const t = useTranslations('Groups');
  return (
    <li
      data-group={group.id}
      className={cn(
        CARD,
        'relative flex flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong hover:shadow-elevation-xs md:p-5',
      )}
    >
      <div className="flex items-start gap-3">
        <GroupAvatar id={group.id} initials={group.initials} size={48} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <PrefetchLink
            href={groupHref(group.id)}
            aria-label={t('card.open', { name: group.name })}
            className="truncate rounded-sm text-body-md font-semibold text-fg after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:shadow-focus"
          >
            {group.name}
          </PrefetchLink>
          <p className="flex min-w-0 items-center gap-1.5 text-caption text-fg-secondary">
            <ShellIcon name="book" size={14} className="shrink-0 text-icon" />
            <span className="truncate">{group.exam?.name ?? t('card.noExam')}</span>
            <span aria-hidden>·</span>
            <span className="shrink-0">{t(`visibility.${group.visibility}`)}</span>
          </p>
        </div>
      </div>
      {group.description ? (
        <p className="line-clamp-2 text-body-sm text-fg-secondary">{group.description}</p>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-caption text-fg-secondary">
          <ShellIcon name="groups" size={14} className="text-icon" />
          {t('card.members', { count: group.memberCount, limit: group.memberLimit })}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {group.status === 'suspended' ? (
            <Pill tone="neutral" className="bg-warning-bg text-warning-fg">
              {t('card.suspended')}
            </Pill>
          ) : null}
          {group.isFull ? <Pill tone="neutral">{t('card.full')}</Pill> : null}
          {group.myRole ? <RoleBadge role={group.myRole} /> : null}
        </span>
      </div>
      {note ? <p className="text-caption text-fg-tertiary">{note}</p> : null}
      {/* Above the card's link, so the buttons stay clickable. */}
      {actions ? <div className="relative z-10 flex gap-2">{actions}</div> : null}
    </li>
  );
}
