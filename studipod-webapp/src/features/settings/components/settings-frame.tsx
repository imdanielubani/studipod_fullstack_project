'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import {
  activeMenuItem,
  menuItem,
  SETTINGS_MENU,
  SETTINGS_ROOT,
  type MenuItem,
  type MenuItemId,
} from '../lib/sections';
import { useSettingsStore } from '../lib/settings-store';
import { SettingsPanel, ToneBadge } from './settings-panel';

const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** Who is signed in, for the page header ("Daniel Ubani · email · Free plan"). */
export function useAccountSummary() {
  const t = useTranslations('Settings');
  const data = useShellData();
  const personal = useSettingsStore((state) => state.personal);
  const name = `${personal.firstName} ${personal.lastName}`.trim();
  const email = personal.email || data.user?.email || '';
  const plan = t(`plans.${data.plan}`);
  return { name, firstName: personal.firstName, email, plan, planId: data.plan };
}

/**
 * Settings and Help pages (design 25 · Settings & Help, redesigned 16 Dec 2026). The Settings
 * home draws its own page. Every other page: "‹ Settings" over its name, then its panel (a
 * coloured banner over the setting), beside the coloured side menu on wide screens. Phones:
 * the top bar names the page and has Back, and the panel's banner opens the page.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('Settings');
  const pathname = usePathname();
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const seedFromSession = useSettingsStore((state) => state.seedFromSession);
  useEffect(() => {
    if (candidate) seedFromSession(candidate);
  }, [candidate, seedFromSession]);
  const loadCookieChoices = useSettingsStore((state) => state.loadCookieChoices);
  useEffect(() => {
    loadCookieChoices();
  }, [loadCookieChoices]);

  const active = activeMenuItem(pathname);
  if (pathname === SETTINGS_ROOT || active === null) return <>{children}</>;

  const item = menuItem(active);
  const title = t(`Nav.items.${active}`);
  // Help pages and legal documents aren't made of settings cards: they get the rows' padding.
  const isFreeform = active === 'help' || pathname.split('/').length > 3;
  return (
    <div className="flex flex-col gap-5">
      <header className="hidden flex-col items-start gap-1.5 md:flex">
        <Link
          href={SETTINGS_ROOT}
          className="flex items-center gap-1.5 rounded-sm text-body-md font-medium text-link transition-colors duration-150 ease-out hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="chev-left" size={16} />
          {t('title')}
        </Link>
        <h1 className="text-h1 font-bold tracking-[-0.45px] text-fg">{title}</h1>
      </header>
      <h1 className="sr-only md:hidden">{title}</h1>

      <div className="flex items-start gap-7">
        <SideMenu active={active} className="sticky top-0 hidden w-[280px] shrink-0 xl:flex" />
        <div className="@container flex min-w-0 flex-1 flex-col">
          <SettingsPanel
            key={active}
            title={title}
            subtitle={t(`Nav.banners.${active}`)}
            icon={item.icon}
            tone={item.tone}
          >
            {isFreeform ? <div className="md:p-6">{children}</div> : children}
          </SettingsPanel>
        </div>
      </div>
    </div>
  );
}

/** Desktop: every setting in its group, each with its coloured badge (design "Settings menu"). */
function SideMenu({ active, className }: { active: MenuItemId; className?: string }) {
  const t = useTranslations('Settings.Nav');
  return (
    <nav
      aria-label={t('label')}
      className={cn('flex-col gap-1 rounded-[20px] border border-line bg-surface p-3', className)}
    >
      {SETTINGS_MENU.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <p className={cn(OVERLINE, 'px-2.5 pt-2.5 pb-1')}>{t(`groups.${group.id}`)}</p>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.id}>
                <SideMenuLink item={item} isActive={item.id === active} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SideMenuLink({ item, isActive }: { item: MenuItem; isActive: boolean }) {
  const t = useTranslations('Settings.Nav');
  const label = t(`items.${item.id}`);
  return (
    <Link
      href={item.href}
      aria-current={isActive ? 'page' : undefined}
      aria-label={item.isElsewhere ? t('elsewhere', { label }) : undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl px-2.5 py-2 text-body-md',
        'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none',
        isActive
          ? 'bg-brand-soft font-medium text-info-fg'
          : cn('hover:bg-canvas', item.isDanger ? 'text-danger-fg' : 'text-fg'),
      )}
    >
      <ToneBadge icon={item.icon} tone={item.tone} size="sm" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {isActive ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-link" /> : null}
    </Link>
  );
}

/** Gives a Settings or Help page its phone top bar: Back to its list and its own title. */
export function PhoneTitle({
  title,
  backHref,
  hasTabBar = false,
}: {
  title: string;
  backHref: Route;
  hasTabBar?: boolean;
}) {
  usePhonePageHeader({ title, backHref, hasTabBar });
  return null;
}

/** Overline heading for a group of rows (phone menu, Help search results). */
export function Overline({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className={OVERLINE}>
      {children}
    </p>
  );
}

/** Chevron row inside a white list card (phone menu, Help topics). */
export function ListRow({
  href,
  icon,
  iconClassName,
  label,
  isDanger = false,
  onClick,
}: {
  href?: Route;
  icon: Parameters<typeof ShellIcon>[0]['name'];
  iconClassName?: string;
  label: string;
  isDanger?: boolean;
  onClick?: () => void;
}) {
  const className = cn(
    'flex h-11 w-full cursor-pointer items-center gap-3 px-4 text-left text-body-md',
    'transition-colors duration-150 ease-out hover:bg-canvas active:bg-subtle',
    'focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none',
    isDanger ? 'text-danger-fg' : 'text-fg',
  );
  const content = (
    <>
      <ShellIcon
        name={icon}
        size={20}
        className={cn(isDanger ? 'text-icon-danger' : 'text-icon-strong', iconClassName)}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <ShellIcon name="chev-right" size={18} className="text-icon" />
    </>
  );
  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

/** White rounded list of rows, with hairlines between them. */
export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cn('overflow-hidden rounded-2xl border border-line bg-surface py-1', className)}>
      {children}
    </ul>
  );
}
