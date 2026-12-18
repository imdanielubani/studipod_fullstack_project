'use client';

import { PrefetchLink } from './prefetch-link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utilities/cn';

import { MORE_SHEET_LINKS, USER_SHEET_LINKS, type AccountLink } from '../lib/account-links';
import { MORE_SHORTCUTS } from '../lib/navigation';
import type { ShellData } from '../lib/shell-data';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

/** Sheet rows: 48px, 20px icon, chevron; pressed rows tint `bg-subtle`. */
const ROW = cn(
  'flex h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-body-md font-medium',
  'transition-colors duration-150 ease-out active:bg-subtle',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

function SheetLink({
  link,
  label,
  onClose,
}: {
  link: AccountLink;
  label: string;
  onClose: () => void;
}) {
  return (
    <PrefetchLink href={link.href} onClick={onClose} className={cn(ROW, 'text-fg')}>
      <ShellIcon name={link.icon} size={20} className="text-icon" />
      <span className="flex-1">{label}</span>
      <ShellIcon name="chev-right" size={18} className="text-icon" />
    </PrefetchLink>
  );
}

function LogOutRow({ label, onLogOut }: { label: string; onLogOut: () => void }) {
  return (
    <button
      type="button"
      onClick={onLogOut}
      className={cn(ROW, 'text-danger-fg active:bg-danger-bg')}
    >
      <ShellIcon name="logout" size={20} className="text-icon-danger" />
      <span className="flex-1">{label}</span>
    </button>
  );
}

type SheetProps = { open: boolean; onClose: () => void; onLogOut: () => void };

/**
 * Phone "More" sheet (design "Mobile / More menu open"): six shortcuts, then Account (your
 * profile), Subscription, Settings, Help and Log out. Slides up on the drawer curve (from Dialog).
 */
export function MoreSheet({ open, onClose, onLogOut }: SheetProps) {
  const t = useTranslations('Shell');
  const titleId = useId();
  return (
    <Dialog
      isSheetOnPhone
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:hidden"
      contentClassName="gap-3 px-4"
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('More.title')}
      </h2>
      <ul className="grid enter-stagger grid-cols-3 gap-2">
        {MORE_SHORTCUTS.map((item) => (
          <li key={item.id}>
            <PrefetchLink
              href={item.href}
              onClick={onClose}
              className={cn(
                'flex flex-col items-center gap-2 rounded-lg border border-line bg-canvas px-2 py-3 text-center',
                'transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] active:bg-subtle',
                'focus-visible:shadow-focus focus-visible:outline-none motion-reduce:active:scale-100',
              )}
            >
              <ShellIcon name={item.icon} size={24} className="text-icon-brand" />
              <span className="text-caption font-medium whitespace-nowrap text-fg">
                {t(`Nav.${item.id}`)}
              </span>
            </PrefetchLink>
          </li>
        ))}
      </ul>
      <div className="flex flex-col">
        {MORE_SHEET_LINKS.map((link) => (
          <SheetLink key={link.id} link={link} label={t(`Account.${link.id}`)} onClose={onClose} />
        ))}
        <LogOutRow label={t('Account.logOut')} onLogOut={onLogOut} />
      </div>
    </Dialog>
  );
}

/**
 * Phone account sheet (design "Mobile / User menu (sheet)"), opened from the avatar:
 * who is signed in and their plan, then profile and account links and Log out.
 */
export function UserSheet({ open, onClose, onLogOut, data }: SheetProps & { data: ShellData }) {
  const t = useTranslations('Shell');
  const titleId = useId();
  return (
    <Dialog
      isSheetOnPhone
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:hidden"
      contentClassName="gap-3 px-4 pb-[max(32px,env(safe-area-inset-bottom))]"
    >
      <div className="flex h-12 items-center gap-3">
        <Avatar initials={data.user?.initials} photoUrl={data.user?.photoUrl} size={48} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={titleId} className="truncate text-h4 font-semibold text-fg">
            {data.user?.name || t('Account.menuLabel')}
          </h2>
          <p className="truncate text-caption text-fg-tertiary">
            {data.user
              ? t('Account.emailAndPlan', {
                  email: data.user.email,
                  plan: t(`Account.plan.${data.plan}`),
                })
              : t('Account.planOnly', { plan: t(`Account.plan.${data.plan}`) })}
          </p>
        </div>
      </div>
      <div className="flex flex-col">
        {USER_SHEET_LINKS.map((link) => (
          <SheetLink key={link.id} link={link} label={t(`Account.${link.id}`)} onClose={onClose} />
        ))}
        <LogOutRow label={t('Account.logOut')} onLogOut={onLogOut} />
      </div>
    </Dialog>
  );
}
