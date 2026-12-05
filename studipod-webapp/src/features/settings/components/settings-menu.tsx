'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { LogOutDialog } from '@/features/authentication/components/log-out-dialog';
import { cn } from '@/lib/utilities/cn';

import { PHONE_MENU, settingsHref } from '../lib/sections';
import { profileCompletion, useSettingsStore } from '../lib/settings-store';
import { ListCard, ListRow, Overline, useAccountSummary } from './settings-frame';

/**
 * Phone Settings (design "Mobile / Settings — menu"): who is signed in, with how complete
 * their profile is, then one list per group and Log out. Each row opens its own page.
 */
export function SettingsMenu({ className }: { className?: string }) {
  const t = useTranslations('Settings');
  const summary = useAccountSummary();
  const profile = useSettingsStore((state) => state.profile);
  const [isLogOutOpen, setIsLogOutOpen] = useState(false);
  const initials = `${summary.name.split(' ')[0]?.[0] ?? ''}${summary.name.split(' ')[1]?.[0] ?? ''}`;
  const profileLine = t('Menu.profileSummary', {
    plan: summary.plan,
    percent: profileCompletion(profile),
  });

  return (
    <div className={cn('flex enter-stagger flex-col gap-4', className)}>
      <Link
        href={settingsHref('profile')}
        aria-label={t('Menu.openProfile', { name: summary.name, summary: profileLine })}
        className={cn(
          'flex items-center gap-3 rounded-2xl border border-line bg-surface p-4',
          'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle',
        )}
      >
        {profile.photoUrl ? (
          // A local preview of the chosen photo (object URL), not an optimisable asset.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.photoUrl}
            alt=""
            className="size-12 shrink-0 rounded-full object-cover"
          />
        ) : (
          <Avatar initials={initials} size={48} />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body-lg font-semibold text-fg">{summary.name}</span>
          <span className="truncate text-body-sm text-fg-secondary">{profileLine}</span>
        </span>
        <ShellIcon name="chev-right" size={18} className="text-icon" />
      </Link>

      {PHONE_MENU.map((group) => (
        <nav
          key={group.id}
          aria-labelledby={`settings-menu-${group.id}`}
          className="flex flex-col gap-2"
        >
          <Overline id={`settings-menu-${group.id}`}>{t(`Nav.groups.${group.id}`)}</Overline>
          <ListCard>
            {group.items.map((item) => (
              <li key={item.id}>
                <ListRow
                  href={item.href}
                  icon={item.icon}
                  label={t(`Nav.items.${item.id}`)}
                  isDanger={item.isDanger}
                />
              </li>
            ))}
          </ListCard>
        </nav>
      ))}

      <button
        type="button"
        onClick={() => setIsLogOutOpen(true)}
        className={cn(
          'mx-auto flex h-11 cursor-pointer items-center gap-2 rounded-md px-4 text-body-md font-medium text-danger-fg',
          'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-danger-bg',
        )}
      >
        <ShellIcon name="logout" size={18} />
        {t('Menu.logOut')}
      </button>
      <LogOutDialog open={isLogOutOpen} onClose={() => setIsLogOutOpen(false)} />
    </div>
  );
}
