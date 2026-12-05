'use client';

import { LogOut, PanelLeft } from 'lucide-react';
import { useState } from 'react';

import { BrandLogo } from '@/components/shared/brand-logo';
import { Avatar } from '@/components/ui/avatar';
import type { NavLocation, NavSection } from '@/config/navigation';
import { cn } from '@/lib/utils';

import { CollapsedSidebar } from './collapsed-sidebar';
import { NavList, type NavCounts } from './nav-list';

export type SidebarAccount = {
  fullName: string;
  initials: string;
  photoUrl: string | null;
  roleLabel: string | null;
};

type SidebarProps = {
  sections: ReadonlyArray<NavSection>;
  active: NavLocation | null;
  openGroupKey: string | null;
  onToggleGroup: (groupKey: string) => void;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  account: SidebarAccount;
  onSignOut: () => void;
  counts?: NavCounts;
};

/** Content shown after a toggle by the user fades in. */
const CONTENT_ENTER = 'transition-opacity duration-150 ease-ui-out starting:opacity-0';

/**
 * Desktop sidebar: expanded (264px) with labels and dropdown groups, or
 * collapsed (72px) icons with a flyout per group.
 *
 * Toggling slides the frame between the two widths and fades the new content
 * in. Only a toggle by the user animates; the first paint and a mode change
 * caused by resizing the window stay instant.
 */
export function Sidebar({ isCollapsed, onToggleCollapsed, ...props }: SidebarProps) {
  const [isToggledByUser, setIsToggledByUser] = useState(false);
  const toggle = () => {
    setIsToggledByUser(true);
    onToggleCollapsed();
  };
  const contentClassName = isToggledByUser ? CONTENT_ENTER : undefined;

  return (
    <div
      className={cn(
        // Clips the content while the width changes; flyouts are fixed, so they are not clipped.
        'sticky top-0 z-30 h-dvh shrink-0 overflow-hidden bg-sidebar',
        isToggledByUser && 'transition-[width] duration-200 ease-ui-in-out',
        isCollapsed ? 'w-[72px]' : 'w-[264px]',
      )}
    >
      {isCollapsed ? (
        <CollapsedSidebar
          sections={props.sections}
          active={props.active}
          counts={props.counts}
          account={props.account}
          onExpand={toggle}
          className={contentClassName}
        />
      ) : (
        <ExpandedSidebar {...props} onToggleCollapsed={toggle} className={contentClassName} />
      )}
    </div>
  );
}

function ExpandedSidebar({
  sections,
  active,
  openGroupKey,
  onToggleGroup,
  onToggleCollapsed,
  account,
  onSignOut,
  counts,
  className,
}: Omit<SidebarProps, 'isCollapsed'> & { className?: string }) {
  return (
    <aside className={cn('flex h-full w-[264px] flex-col px-3 pt-4 pb-4', className)}>
      <div className="flex items-center justify-between pr-2 pb-1 pl-3">
        <BrandLogo className="w-[124px]" />
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="-mr-1.5 grid size-8 place-items-center rounded-md text-on-sidebar hover:bg-sidebar-hover hover:text-white focus-visible:shadow-focus focus-visible:outline-none"
        >
          <PanelLeft aria-hidden className="size-[18px]" />
        </button>
      </div>

      <nav
        aria-label="Main"
        // Scrolls with the wheel, touch and keyboard, without a visible scrollbar.
        className="-mx-1 min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto px-1 pb-4 [&::-webkit-scrollbar]:hidden"
      >
        <NavList
          sections={sections}
          active={active}
          openGroupKey={openGroupKey}
          onToggleGroup={onToggleGroup}
          counts={counts}
        />
      </nav>

      <div className="flex items-center gap-3 rounded-lg bg-sidebar-hover px-3 py-2">
        <Avatar initials={account.initials} photoUrl={account.photoUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-md font-medium text-white">{account.fullName}</p>
          {account.roleLabel ? (
            <p className="truncate text-caption text-on-sidebar-muted">{account.roleLabel}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="-mr-1 grid size-8 shrink-0 place-items-center rounded-md text-on-sidebar hover:bg-sidebar hover:text-white focus-visible:shadow-focus focus-visible:outline-none"
        >
          <LogOut aria-hidden className="size-[18px]" />
        </button>
      </div>
    </aside>
  );
}
