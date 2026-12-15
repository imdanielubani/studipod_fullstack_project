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

import { activeMenuItem, HELP_ROOT, SIDE_MENU, type MenuItem } from '../lib/sections';
import { useSettingsStore } from '../lib/settings-store';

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
 * Settings and Help pages (design 25 · Settings & Help). Tablet and desktop: the page title
 * over a 200–220px menu beside the page. Phones: the menu is its own page (`/settings`) and
 * every section opens full-width under the top bar, which names it.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('Settings');
  const th = useTranslations('Help');
  const pathname = usePathname();
  const summary = useAccountSummary();
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const seedFromSession = useSettingsStore((state) => state.seedFromSession);
  useEffect(() => {
    if (candidate) seedFromSession(candidate);
  }, [candidate, seedFromSession]);
  const loadCookieChoices = useSettingsStore((state) => state.loadCookieChoices);
  useEffect(() => {
    loadCookieChoices();
  }, [loadCookieChoices]);
  const isHelp = pathname === HELP_ROOT || pathname.startsWith(`${HELP_ROOT}/`);
  const title = isHelp ? th('title') : t('title');
  const subtitle = isHelp
    ? th('subtitle')
    : t('summary', { name: summary.name, email: summary.email, plan: summary.plan });

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <header className="hidden flex-col gap-1 md:flex">
        <h1 className="text-h1 font-bold text-fg">{title}</h1>
        <p className="text-body-md text-fg-secondary">{subtitle}</p>
      </header>
      <h1 className="sr-only md:hidden">{title}</h1>

      <div className="flex items-start gap-6">
        <SideMenu
          active={activeMenuItem(pathname)}
          className="sticky top-0 hidden w-[200px] shrink-0 md:flex lg:w-[220px]"
        />
        <div className="@container flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

function SideMenu({ active, className }: { active: string | null; className?: string }) {
  const t = useTranslations('Settings.Nav');
  return (
    <nav aria-label={t('label')} className={cn('flex-col gap-2', className)}>
      {SIDE_MENU.map((group) => (
        <div key={group.id} className="flex flex-col gap-1 pb-2">
          <p className={OVERLINE}>{t(`groups.${group.id}`)}</p>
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
        'flex items-center gap-1 rounded-lg px-3 py-2 text-body-sm',
        'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
        isActive
          ? 'bg-brand-soft font-medium text-link'
          : cn('hover:bg-subtle', item.isDanger ? 'text-danger-fg' : 'text-fg'),
      )}
    >
      {label}
      {item.isElsewhere ? <span aria-hidden>↗</span> : null}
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
