'use client';

import { PrefetchLink } from './prefetch-link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import type { NavItem } from '../lib/navigation';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

type NavLinkProps = {
  item: NavItem;
  isActive: boolean;
  isCollapsed: boolean;
  /** Pending requests or unread messages; hidden at 0. */
  count?: number;
  onNavigate?: () => void;
  /** Account: the signed-in candidate's photo (or initials) in place of the icon. */
  person?: { initials?: string; photoUrl?: string | null } | null;
};

/**
 * Sidebar link (design "Nav Item"): 232×36 with label and count on the full sidebar, a
 * 40×36 icon on the rail where a count becomes a pink dot and the name shows as a
 * tooltip. Hover and selection ease their colours over 150ms.
 */
export function NavLink({
  item,
  isActive,
  isCollapsed,
  count = 0,
  onNavigate,
  person,
}: NavLinkProps) {
  const t = useTranslations('Shell.Nav');
  const label = t(item.id);
  const hasCount = count > 0;
  const name = hasCount ? t('withCount', { label, count }) : label;

  return (
    <PrefetchLink
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      aria-label={isCollapsed || hasCount ? name : undefined}
      className={cn(
        'group/nav relative flex h-9 shrink-0 items-center rounded-md transition-colors duration-150 ease-out',
        'focus-visible:shadow-focus focus-visible:outline-none',
        isCollapsed ? 'w-10 justify-center' : 'w-full gap-3 px-3',
        isActive
          ? 'bg-brand-soft text-icon-brand'
          : 'text-icon hover:bg-subtle hover:text-icon-strong',
      )}
    >
      {person ? (
        <Avatar
          initials={person.initials}
          photoUrl={person.photoUrl}
          size={24}
          className={cn(isActive && 'ring-2 ring-line-brand')}
        />
      ) : (
        <ShellIcon name={item.icon} size={20} />
      )}
      {isCollapsed ? (
        <>
          {hasCount ? (
            <span
              aria-hidden
              className="absolute top-[5px] right-[6px] size-2 rounded-full bg-brand-accent"
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-1.5 left-[calc(100%+9px)] z-30 rounded-sm bg-brand-dark px-2 py-1 text-caption font-medium whitespace-nowrap text-on-brand opacity-0 shadow-elevation-md',
              'transition-opacity duration-150 ease-out',
              'group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100',
            )}
          >
            {label}
          </span>
        </>
      ) : (
        <>
          <span
            className={cn(
              'flex-1 animate-fade-in truncate text-body-md font-medium transition-colors duration-150 ease-out',
              isActive ? 'text-info-fg' : 'text-fg-secondary group-hover/nav:text-fg',
            )}
          >
            {label}
          </span>
          {hasCount ? (
            <span
              aria-hidden
              className="rounded-full bg-action-primary px-[7px] py-px text-caption font-medium whitespace-nowrap text-on-brand"
            >
              {count}
            </span>
          ) : null}
        </>
      )}
    </PrefetchLink>
  );
}
