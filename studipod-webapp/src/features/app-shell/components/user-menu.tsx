'use client';

import { PrefetchLink } from './prefetch-link';
import { useTranslations } from 'next-intl';
import { useEffect, type RefObject } from 'react';

import { cn } from '@/lib/utilities/cn';

import { handleMenuKeyDown } from '../hooks/use-dropdown';
import { USER_MENU_LINKS } from '../lib/account-links';
import type { ShellData } from '../lib/shell-data';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

/** Menu rows: 36px, 18px icon, 14/20 medium label; highlighted rows tint `bg-subtle`. */
const ROW = cn(
  'flex h-9 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-body-md font-medium',
  'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none',
);

type UserMenuProps = {
  id: string;
  data: ShellData;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: (returnFocus?: boolean) => void;
  onLogOut: () => void;
};

/**
 * User menu (design "User Menu"): 280px card under the avatar with who is signed in, the
 * plan, account links and Log out (which asks for confirmation first).
 *
 * Motion: it fades and grows from 96% out of its top-right corner, towards the trigger.
 */
export function UserMenu({ id, data, panelRef, onClose, onLogOut }: UserMenuProps) {
  const t = useTranslations('Shell.Account');

  // Keyboard users land on the first item, as in a native menu.
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [panelRef]);

  return (
    <div
      ref={panelRef}
      id={id}
      className="absolute top-[calc(100%+10px)] right-0 z-40 flex w-[280px] origin-top-right animate-in flex-col gap-0.5 rounded-lg border border-line bg-surface p-2 shadow-elevation-md ease-out animation-duration-150 zoom-in-96"
    >
      <div className="flex items-center gap-3 p-3">
        <Avatar initials={data.user?.initials} photoUrl={data.user?.photoUrl} size={40} />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-body-md font-medium text-fg">{data.user?.name}</p>
          <p className="truncate text-caption text-fg-tertiary">{data.user?.email}</p>
        </div>
        <span className="rounded-full bg-neutral-bg px-2 py-0.5 text-caption font-medium text-fg-secondary">
          {t(`plan.${data.plan}`)}
        </span>
      </div>
      <span aria-hidden className="h-px bg-line" />
      <div
        role="menu"
        aria-label={t('menuLabel')}
        onKeyDown={handleMenuKeyDown}
        className="flex flex-col gap-0.5"
      >
        {USER_MENU_LINKS.map((link) => (
          <PrefetchLink
            key={link.id}
            href={link.href}
            role="menuitem"
            onClick={() => onClose()}
            className={cn(ROW, 'text-fg')}
          >
            <ShellIcon name={link.icon} size={18} className="text-icon" />
            <span className="flex-1">{t(link.id)}</span>
          </PrefetchLink>
        ))}
        <span aria-hidden className="my-0.5 h-px bg-line" />
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onLogOut();
          }}
          className={cn(ROW, 'text-danger-fg hover:bg-danger-bg focus-visible:bg-danger-bg')}
        >
          <ShellIcon name="logout" size={18} className="text-icon-danger" />
          <span className="flex-1">{t('logOut')}</span>
        </button>
      </div>
    </div>
  );
}
