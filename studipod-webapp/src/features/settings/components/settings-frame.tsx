'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import {
  activeMenuItem,
  isPlanSubpage,
  menuItem,
  SETTINGS_MENU,
  SETTINGS_ROOT,
  isUnbanneredSection,
  type MenuItem,
  type MenuItemId,
} from '../lib/sections';
import { useSettingsStore } from '../lib/settings-store';
import { SettingsPanel, ToneBadge } from './settings-panel';

const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** Who is signed in, for the page header ("Name · email · Free plan"). */
export function useAccountSummary() {
  const t = useTranslations('Settings');
  const data = useShellData();
  const personal = useSettingsStore((state) => state.personal);
  // The session's name until Settings has seeded its copy (pages outside Settings too).
  const name = `${personal.firstName} ${personal.lastName}`.trim() || data.user?.name || '';
  const firstName = personal.firstName || name.split(' ')[0] || '';
  const email = personal.email || data.user?.email || '';
  // The plan's own name from the billing API ("Plus plan"), the session's until it answers.
  const planName = data.billing?.planName ?? null;
  const plan = planName ? t('planNamed', { plan: planName }) : t(`plans.${data.plan}`);
  return { name, firstName, email, plan, planId: data.plan, planName };
}

/** From here the side menu shows, stays still and only the setting beside it scrolls. */
const DESKTOP_UP = '(min-width: 1280px)';

/**
 * Settings and Help pages (design 25 · Settings & Help, redesigned 16 Dec 2026). The Settings
 * home draws its own page, and so do the full-width Plan & billing pages (comparing plans,
 * checkout, an invoice). Every other page: "‹ Settings" over its name, then its panel (a
 * coloured banner over the setting), beside the coloured side menu on wide screens. There
 * the page fits the window: the menu never moves and only the setting scrolls. Notifications
 * and Plan & billing have a line under the name and their own cards instead of a banner.
 * Phones: the top bar names the page and has Back, and the panel's banner opens the page.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const t = useTranslations('Settings');
  const pathname = usePathname();
  const isDesktop = useMediaQuery(DESKTOP_UP, false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const seedFromSession = useSettingsStore((state) => state.seedFromSession);
  useEffect(() => {
    if (candidate) seedFromSession(candidate);
  }, [candidate, seedFromSession]);
  const loadCookieChoices = useSettingsStore((state) => state.loadCookieChoices);
  useEffect(() => {
    loadCookieChoices();
  }, [loadCookieChoices]);
  // Another setting opens at its top; the menu beside it stays where it is.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [pathname]);

  const active = activeMenuItem(pathname);
  if (pathname === SETTINGS_ROOT || active === null || isPlanSubpage(pathname)) {
    return <>{children}</>;
  }

  const item = menuItem(active);
  // Blocked users is titled Muted and blocked: it lists people muted in the Feed too.
  const title = active === 'blocked' ? t('Nav.pageTitles.blocked') : t(`Nav.items.${active}`);
  const unbannered = isUnbanneredSection(active) ? active : null;
  const isUnbannered = unbannered !== null;
  // Help pages and legal documents aren't made of settings cards: they get the rows' padding.
  const isFreeform = active === 'help' || pathname.split('/').length > 3;
  return (
    <div
      // The shell lets a page marked data-fill-height fit the window and scroll inside.
      data-fill-height={isDesktop || undefined}
      // Design "Page header": 28px under the top bar on desktop, then the body 20px below.
      className="flex flex-col gap-5 lg:pt-5 xl:min-h-0 xl:flex-1"
    >
      <PageIntro
        title={title}
        // Pages with a banner show their icon there; the others show it beside the title.
        icon={unbannered ? item.icon : undefined}
        description={unbannered ? t(`Nav.pageSubtitles.${unbannered}`) : undefined}
        eyebrow={
          <Link
            href={SETTINGS_ROOT}
            className="flex items-center gap-1.5 rounded-sm text-body-md font-medium text-link transition-colors duration-150 ease-out hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="chev-left" size={16} />
            {t('title')}
          </Link>
        }
      />

      <div className="flex items-start gap-7 xl:min-h-0 xl:flex-1">
        <SideMenu
          active={active}
          className="scrollbar-none hidden max-h-full w-[280px] shrink-0 self-stretch overflow-y-auto xl:flex"
        />
        {/* The setting keeps its full height (never squeezed to the window) so this pane scrolls. */}
        <div
          ref={scrollRef}
          className="@container scrollbar-none flex min-w-0 flex-1 flex-col *:shrink-0 xl:-m-1 xl:max-h-[calc(100%+0.5rem)] xl:self-stretch xl:overflow-y-auto xl:p-1"
        >
          {isUnbannered ? (
            <div key={active} className="flex animate-enter flex-col gap-4 md:gap-5 xl:flex-1">
              {children}
            </div>
          ) : (
            <SettingsPanel
              key={active}
              title={title}
              subtitle={t(`Nav.banners.${active}`)}
              icon={item.icon}
              tone={item.tone}
            >
              {isFreeform ? <div className="md:p-6">{children}</div> : children}
            </SettingsPanel>
          )}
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
