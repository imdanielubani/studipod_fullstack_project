'use client';

import { PrefetchLink } from './prefetch-link';
import type { Route } from 'next';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { NAV_BACK } from '@/components/motion/page-transition';
import { cn } from '@/lib/utilities/cn';

import type { IntentHandlers } from '../hooks/use-prefetch-on-intent';
import { isActivePath, SHELL_ROUTES, TAB_ITEMS, type TabItem } from '../lib/navigation';
import type { ShellData } from '../lib/shell-data';
import { Avatar } from './avatar';
import { ShellIcon } from './shell-icon';

let firstPath: string | null = null;
let hasInAppHistory = false;

/** Called by the shell on every page change: Back may only go back within the app. */
export function markInAppNavigation(pathname: string): void {
  if (firstPath === null) firstPath = pathname;
  else if (pathname !== firstPath) hasInAppHistory = true;
}

const BAR_BUTTON = cn(
  'relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-icon-strong',
  'transition-colors duration-150 ease-out active:bg-subtle',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

type MobileTopBarProps =
  | {
      kind: 'home';
      title: string;
      /** Where Search goes when the page has its own (the Feed searches the Feed). */
      searchHref?: Route;
      searchLabel?: string;
      data: ShellData;
      onOpenAccount: () => void;
    }
  | {
      kind: 'page';
      title: string;
      backHref: string;
      trailing?: ReactNode;
      /** Makes the title a button (a group chat's name opens Group info). */
      onTitleClick?: () => void;
      /** Starts loading what the title button opens when it is touched or focused. */
      titleIntent?: IntentHandlers;
    };

/**
 * Phone top bar (design "Mobile Top Bar", 56px). Tab pages: app icon, title, Search,
 * Notifications and the avatar (account sheet). Pushed pages: Back and the title.
 * It stays at the top while the page scrolls under it.
 */
export function MobileTopBar(props: MobileTopBarProps) {
  const t = useTranslations('Shell');
  const router = useRouter();

  if (props.kind === 'page') {
    const goBack = () => {
      // Back to where the candidate came from inside the app, else to the parent page
      // (someone who arrived from another site or a link stays in the app).
      if (hasInAppHistory) router.back();
      else router.push(props.backHref as typeof SHELL_ROUTES.home, { transitionTypes: [NAV_BACK] });
    };
    return (
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-surface px-2 md:hidden">
        <button
          type="button"
          onClick={goBack}
          aria-label={t('MobileBar.back')}
          className={BAR_BUTTON}
        >
          <ShellIcon name="chev-left" size={24} />
        </button>
        {props.onTitleClick ? (
          <button
            type="button"
            {...props.titleIntent}
            onClick={props.onTitleClick}
            aria-haspopup="dialog"
            className="min-h-11 min-w-0 flex-1 cursor-pointer truncate rounded-lg text-left text-h4 font-semibold text-fg transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none active:text-link motion-reduce:transition-none"
          >
            {props.title}
          </button>
        ) : (
          <p className="min-w-0 flex-1 truncate text-h4 font-semibold text-fg">{props.title}</p>
        )}
        {/* An action of the page (a conversation's ⋯), else a spacer that keeps the title
            optically centred between Back and the edge. */}
        {props.trailing ?? <span aria-hidden className="size-11 shrink-0" />}
      </header>
    );
  }

  const { data, onOpenAccount } = props;
  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-surface px-4 md:hidden">
      <PrefetchLink
        href={SHELL_ROUTES.home}
        aria-label={t('homeLink')}
        className="relative size-8 shrink-0 overflow-hidden rounded-lg border border-line bg-surface focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Image
          src="/images/studipod-mark.png"
          alt=""
          width={6}
          height={22}
          unoptimized
          className="absolute inset-y-[17.5%] left-1/2 h-[65%] w-auto -translate-x-1/2 object-contain"
        />
      </PrefetchLink>
      <p className="ml-3 min-w-0 flex-1 truncate text-h4 font-semibold text-fg">{props.title}</p>
      <PrefetchLink
        href={props.searchHref ?? SHELL_ROUTES.search}
        aria-label={props.searchLabel ?? t('MobileBar.search')}
        className={BAR_BUTTON}
      >
        <ShellIcon name="search" size={22} />
      </PrefetchLink>
      <PrefetchLink
        href={SHELL_ROUTES.notifications}
        aria-label={
          data.hasUnreadNotifications ? t('TopBar.notificationsUnread') : t('TopBar.notifications')
        }
        className={BAR_BUTTON}
      >
        <ShellIcon name="bell" size={22} />
        {data.hasUnreadNotifications ? (
          <span
            aria-hidden
            className="absolute top-[10px] left-[26px] size-[9px] rounded-full border-2 border-surface bg-brand-accent"
          />
        ) : null}
      </PrefetchLink>
      <button
        data-account-trigger
        type="button"
        onClick={onOpenAccount}
        aria-haspopup="dialog"
        aria-label={
          data.user ? t('Account.open', { name: data.user.name }) : t('Account.menuLabel')
        }
        className="-mr-1.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Avatar initials={data.user?.initials} photoUrl={data.user?.photoUrl} size={32} />
      </button>
    </header>
  );
}

type TabBarProps = {
  data: ShellData;
  isMoreOpen: boolean;
  onOpenMore: () => void;
};

/**
 * Phone tab bar (design "Tab Bar", 64px plus the home-indicator inset): Home, Partners,
 * Sessions, Feed, Messages and More. The active tab is blue with a 32×3 bar on its top edge,
 * which grows in from the centre when the tab becomes active.
 */
export function TabBar({ data, isMoreOpen, onOpenMore }: TabBarProps) {
  const t = useTranslations('Shell');
  const pathname = usePathname();
  const activeTab = TAB_ITEMS.find((tab) => isActivePath(pathname, tab.href));
  const isMoreActive = isMoreOpen || !activeTab;

  return (
    <nav
      aria-label={t('TabBar.label')}
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TAB_ITEMS.map((tab) => (
        <TabLink
          key={tab.id}
          tab={tab}
          isActive={!isMoreOpen && tab === activeTab}
          count={tab.badge ? data.counts[tab.badge] : 0}
        />
      ))}
      <button
        data-more-trigger
        type="button"
        onClick={onOpenMore}
        aria-haspopup="dialog"
        aria-expanded={isMoreOpen}
        className={tabClass(isMoreActive)}
      >
        <TabIndicator isActive={isMoreActive} />
        <ShellIcon name="menu" size={24} />
        <span className={tabLabelClass(isMoreActive)}>{t('TabBar.more')}</span>
      </button>
    </nav>
  );
}

const tabClass = (isActive: boolean) =>
  cn(
    'relative flex h-16 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1',
    'transition-colors duration-150 ease-out active:bg-subtle',
    'focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none',
    isActive ? 'text-icon-brand' : 'text-icon',
  );

const tabLabelClass = (isActive: boolean) =>
  cn(
    'text-caption font-medium whitespace-nowrap transition-colors duration-150 ease-out',
    isActive ? 'text-link' : 'text-fg-tertiary',
  );

function TabIndicator({ isActive }: { isActive: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute -top-px left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-[2px] bg-action-primary',
        'transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-opacity',
        isActive ? 'scale-x-100 opacity-100' : 'scale-x-50 opacity-0',
      )}
    />
  );
}

function TabLink({ tab, isActive, count }: { tab: TabItem; isActive: boolean; count: number }) {
  const t = useTranslations('Shell');
  const label = t(`TabBar.${tab.id}`);
  return (
    <PrefetchLink
      href={tab.href}
      aria-current={isActive ? 'page' : undefined}
      aria-label={count > 0 ? t('Nav.withCount', { label, count }) : undefined}
      className={tabClass(isActive)}
    >
      <TabIndicator isActive={isActive} />
      <ShellIcon name={tab.icon} size={24} />
      {count > 0 ? (
        <span
          aria-hidden
          className="absolute top-1.5 left-[calc(50%+5px)] rounded-full border-2 border-surface bg-action-primary px-1.5 text-caption font-medium text-on-brand"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
      <span className={tabLabelClass(isActive)}>{label}</span>
    </PrefetchLink>
  );
}
