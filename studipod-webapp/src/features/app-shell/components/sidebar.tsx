'use client';

import { PrefetchLink } from './prefetch-link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import {
  isNavItemActive,
  MAIN_GROUP,
  OTHERS_GROUP,
  SHELL_ROUTES,
  STUDY_GROUP,
  type NavGroup,
} from '../lib/navigation';
import type { ShellData } from '../lib/shell-data';
import { NavLink } from './nav-link';
import { ShellIcon } from './shell-icon';
import { UpgradeButton, UpgradeCard } from './upgrade-card';

type SidebarProps = {
  data: ShellData;
  isCollapsed: boolean;
  /** Rail: the logo becomes "Expand sidebar". Full: the panel button collapses. */
  onToggle: () => void;
  /** Tablet overlay: close after following a link. */
  onNavigate?: () => void;
  className?: string;
};

/**
 * Sidebar (design 04 · Layout Patterns): 264px with grouped links, the Upgrade card and
 * Settings at the foot; or the 72px rail with icons, dots for counts, dividers for headings
 * and a sparkle button for the card. The middle scrolls on short screens.
 *
 * Motion: labels, headings and the card fade in as the sidebar opens; colours ease on hover.
 */
export function Sidebar({ data, isCollapsed, onToggle, onNavigate, className }: SidebarProps) {
  const t = useTranslations('Shell');
  const pathname = usePathname();

  const renderGroup = (group: NavGroup, withDivider: boolean) => (
    <div
      role="group"
      aria-label={t(`Groups.${group.id}`)}
      className={cn('flex w-full flex-col gap-0.5', isCollapsed && 'items-center')}
    >
      {group.hasHeading && !isCollapsed ? (
        <p
          aria-hidden
          className="animate-fade-in pb-1 pl-3 text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase"
        >
          {t(`Groups.${group.id}`)}
        </p>
      ) : null}
      {withDivider && isCollapsed ? (
        <span aria-hidden className="mb-0.5 h-px w-6 shrink-0 bg-line" />
      ) : null}
      {group.items.map((item) => (
        <NavLink
          key={item.id}
          item={item}
          isActive={isNavItemActive(pathname, item)}
          isCollapsed={isCollapsed}
          count={item.badge ? data.counts[item.badge] : 0}
          onNavigate={onNavigate}
          person={item.id === 'account' ? data.user : undefined}
        />
      ))}
    </div>
  );

  return (
    <nav
      aria-label={t('Nav.label')}
      className={cn(
        'flex h-full shrink-0 flex-col gap-5 border-r border-line bg-canvas py-4',
        isCollapsed ? 'w-[72px] items-center px-4' : 'w-[264px] px-4',
        // A rail taller than the screen (a phone on its side) scrolls as a whole. Its hover
        // tooltips are clipped then, which only touch screens that short ever see.
        isCollapsed && 'short:scrollbar-none short:overflow-y-auto',
        className,
      )}
    >
      <div
        className={cn(
          'flex h-10 w-full shrink-0 items-center',
          isCollapsed ? 'justify-center' : 'justify-between',
        )}
      >
        {isCollapsed ? (
          <RailLogo onExpand={onToggle} />
        ) : (
          <>
            <PrefetchLink
              href={SHELL_ROUTES.home}
              onClick={onNavigate}
              className="rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
            >
              <Image
                src="/images/studipod-logo.png"
                alt={t('logoAlt')}
                width={118}
                height={21}
                preload
                unoptimized
                className="h-auto w-[118px]"
              />
            </PrefetchLink>
            <button
              data-sidebar-toggle
              type="button"
              onClick={onToggle}
              aria-label={t('collapseSidebar')}
              className={cn(
                'grid size-8 cursor-pointer place-items-center rounded-md text-icon',
                'transition-colors duration-150 ease-out hover:bg-subtle hover:text-icon-strong',
                'focus-visible:shadow-focus focus-visible:outline-none',
              )}
            >
              <ShellIcon name="sidebar" size={20} />
            </button>
          </>
        )}
      </div>

      {/* Groups scroll on short screens; the header and foot stay put. */}
      <div
        className={cn(
          'flex min-h-0 w-full flex-1 flex-col gap-5',
          // The rail's tooltips must overflow it, so only the full sidebar clips.
          isCollapsed
            ? 'items-center short:flex-none'
            : '-mx-1 scrollbar-none overflow-y-auto px-1',
        )}
      >
        {renderGroup(MAIN_GROUP, false)}
        {renderGroup(STUDY_GROUP, true)}
      </div>

      {data.plan === 'free' ? (
        isCollapsed ? (
          <UpgradeButton />
        ) : (
          <UpgradeCard usage={data.videoMinutes} />
        )
      ) : null}
      {renderGroup(OTHERS_GROUP, false)}
    </nav>
  );
}

type RailLogoProps = { onExpand: () => void };

/**
 * Rail header (design "Rail Logo"): the app icon; on hover or focus it turns into the
 * Expand sidebar button with a tooltip. The two faces crossfade over 150ms.
 */
function RailLogo({ onExpand }: RailLogoProps) {
  const t = useTranslations('Shell');
  return (
    <button
      data-sidebar-toggle
      type="button"
      onClick={onExpand}
      aria-label={t('expandSidebar')}
      className={cn(
        'group/logo relative size-10 shrink-0 cursor-pointer rounded-lg border border-line bg-surface',
        'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle',
        'focus-visible:shadow-focus focus-visible:outline-none',
      )}
    >
      <Image
        src="/images/studipod-mark.png"
        alt=""
        width={7}
        height={23}
        unoptimized
        className="absolute inset-y-[17.5%] left-1/2 h-[65%] w-auto -translate-x-1/2 object-contain transition-opacity duration-150 ease-out group-hover/logo:opacity-0 group-focus-visible/logo:opacity-0"
      />
      <span className="absolute inset-0 grid place-items-center text-icon-strong opacity-0 transition-opacity duration-150 ease-out group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100">
        <ShellIcon name="sidebar" size={20} />
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute top-[7px] left-[49px] z-30 rounded-sm bg-brand-dark px-2 py-1 text-caption font-medium whitespace-nowrap text-on-brand opacity-0 shadow-elevation-md transition-opacity duration-150 ease-out group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100"
      >
        {t('expandSidebar')}
      </span>
    </button>
  );
}
