'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import { AppPromptBanner } from '@/features/app-prompts/components/app-prompt-banner';
import { LogOutDialog } from '@/features/authentication/components/log-out-dialog';
import { MessagesBadgeSync } from '@/features/messaging/components/messages-sync';
import { ModerationBanner } from '@/features/moderation/components/moderation-banner';
import { StandingSync } from '@/features/moderation/components/standing-sync';
import { useHasUnseenNotice } from '@/features/moderation/hooks/use-moderation';
import { NotificationsSync } from '@/features/notifications/components/notification-actions';
import { NotificationsLive } from '@/features/notifications/components/notifications-live';
import { SessionsBadgeSync } from '@/features/sessions/components/sessions-sync';
import { BillingSync } from '@/features/subscriptions/components/billing-sync';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { RealtimeConnector } from '@/lib/realtime';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import { isActivePath, navIdForPath, SHELL_ROUTES } from '../lib/navigation';
import { phoneHeaderForPath, usePageHeaderStore } from '../lib/page-header';
import { useShellData } from '../lib/shell-data';
import { setSidebarPreference, useSidebarPreference } from '../lib/sidebar-preference';
import { markInAppNavigation, MobileTopBar, TabBar } from './mobile-bars';
import { MoreSheet, UserSheet } from './mobile-sheets';
import { SearchPalette } from './search-palette';
import { ShellBanner } from './shell-banner';
import { Sidebar } from './sidebar';
import { SidebarDrawer } from './sidebar-drawer';
import { TopBar } from './top-bar';

/** Laptops (1024+) can expand the rail in place; wide desktops (1280+) start expanded. */
const LAPTOP_UP = '(min-width: 1024px)';
const DESKTOP_UP = '(min-width: 1280px)';

type LogOutOrigin = 'account' | 'more';

/** Focus the first matching element that is actually shown (both layouts are in the DOM). */
function focusVisible(selector: string): void {
  const target = Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) => element.offsetParent !== null,
  );
  target?.focus();
}

/** Phone pages pushed over a tab: Back in the top bar and no tab bar. */
const PUSHED_PAGES = [SHELL_ROUTES.notifications, SHELL_ROUTES.search] as const;

/**
 * Candidate app frame (design 04 · Layout Patterns).
 * - Desktop (1280+): 264px sidebar, collapsible to the 72px rail; the choice is remembered.
 * - Laptop (1024–1279): starts on the rail; expands with the logo, remembered.
 * - Tablet (768–1023): the rail; its logo opens the full sidebar over the page.
 * - Phones: a 56px top bar, the page and a 64px tab bar; menus are bottom sheets.
 * Tablet and up: the frame is one screen tall and only the content scrolls beside the
 * sidebar. Phones: the page itself scrolls, so the browser can tuck its own address bar away,
 * and the top bar and tab bar are fixed to the screen edges (spacers keep the content clear
 * of them), so they never move, even while the browser's toolbars slide or the page reaches
 * an end. Banners sit at the top of the content.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('Shell');
  const pathname = usePathname();
  const data = useShellData();
  const isOnline = useOnlineStatus();
  const hasAccountNotice = useHasUnseenNotice();
  const isEmailVerified = useSessionStore(
    (state) => state.session?.candidate.emailVerified ?? true,
  );

  const isTabletUp = useMediaQuery(TABLET_UP);
  const isLaptopUp = useMediaQuery(LAPTOP_UP);
  const isDesktopUp = useMediaQuery(DESKTOP_UP);
  const preference = useSidebarPreference();
  const isRail = !isLaptopUp || (preference ? preference === 'collapsed' : !isDesktopUp);

  // The sidebar's width only animates after the candidate toggles it, never on page load.
  const [hasToggledSidebar, setHasToggledSidebar] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [logOutFrom, setLogOutFrom] = useState<LogOutOrigin | null>(null);

  // A modal hidden by a breakpoint would leave the page inert: close the overlays that
  // belong to the other layout when the window crosses one (rotation, resizing).
  const [layout, setLayout] = useState(`${isTabletUp}-${isLaptopUp}`);
  if (layout !== `${isTabletUp}-${isLaptopUp}`) {
    setLayout(`${isTabletUp}-${isLaptopUp}`);
    setIsDrawerOpen(false);
    setIsMoreOpen(false);
    setIsAccountOpen(false);
  }

  useEffect(() => {
    markInAppNavigation(pathname);
  }, [pathname]);

  // ⌘K / Ctrl+K opens search anywhere in the app, unless another popup is already open.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (document.querySelector('dialog[open]')) return;
      setIsSearchOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleSidebar = () => {
    if (!isLaptopUp) {
      setIsDrawerOpen(true);
      return;
    }
    setHasToggledSidebar(true);
    setSidebarPreference(isRail ? 'expanded' : 'collapsed');
    // The button swaps between the rail logo and the panel button: keep focus on it.
    requestAnimationFrame(() => focusVisible('[data-sidebar-toggle]'));
  };

  const openLogOut = (from: LogOutOrigin) => {
    setIsMoreOpen(false);
    setIsAccountOpen(false);
    setLogOutFrom(from);
  };

  // The menu that opened Log out is gone by now: return focus to what opened that menu.
  const closeLogOut = () => {
    const from = logOutFrom;
    setLogOutFrom(null);
    requestAnimationFrame(() =>
      focusVisible(from === 'more' ? '[data-more-trigger]' : '[data-account-trigger]'),
    );
  };

  // Full sidebar or rail. With no remembered choice the width decides in CSS, so the first
  // paint is already right (the rail below 1280px, the full sidebar from 1280px).
  const railClass =
    preference === 'collapsed'
      ? 'md:flex'
      : preference === 'expanded'
        ? 'md:flex lg:hidden'
        : 'md:flex xl:hidden';
  const fullClass =
    preference === 'collapsed' ? null : preference === 'expanded' ? 'lg:flex' : 'xl:flex';
  // The column the sidebar takes. Its width eases between the rail and the full sidebar so
  // the page slides over instead of jumping (the full sidebar's labels fade in on their own).
  const columnClass =
    preference === 'collapsed'
      ? 'md:w-[72px]'
      : preference === 'expanded'
        ? 'md:w-[72px] lg:w-[264px]'
        : 'md:w-[72px] xl:w-[264px]';

  const pushedPage = PUSHED_PAGES.find((href) => isActivePath(pathname, href));
  // A page can ask for Back and its own title on phones (My exams, an exam's detail).
  const storedHeader = usePageHeaderStore((state) => state.header);
  // A tab page that names itself (the Feed) keeps the tab-page bar.
  const tabHeader = storedHeader?.isTabPage ? storedHeader : null;
  const pageHeader = tabHeader ? null : (storedHeader ?? phoneHeaderForPath(pathname));
  const navId = navIdForPath(pathname);
  const mobileTitle = pushedPage
    ? t(pushedPage === SHELL_ROUTES.search ? 'MobileBar.searchTitle' : 'Notifications.title')
    : (storedHeader?.title ?? (navId ? t(`Nav.${navId}`) : t('appName')));
  const hasTabBar = !pushedPage && ((tabHeader ?? pageHeader)?.hasTabBar ?? true);

  return (
    <div
      data-app-shell
      className="flex min-h-dvh bg-canvas md:h-dvh md:min-h-0 md:overflow-hidden"
      style={{ '--shell-sidebar': isRail ? '72px' : '264px' } as CSSProperties}
    >
      <RealtimeConnector />
      <SessionsBadgeSync />
      <MessagesBadgeSync />
      <NotificationsSync />
      <NotificationsLive />
      <StandingSync />
      <BillingSync />
      <div
        className={cn(
          'sticky top-0 z-20 hidden shrink-0 md:flex',
          columnClass,
          hasToggledSidebar &&
            'transition-[width] duration-200 ease-out motion-reduce:transition-none',
        )}
      >
        <Sidebar
          data={data}
          isCollapsed
          onToggle={toggleSidebar}
          className={cn('hidden', railClass)}
        />
        {fullClass ? (
          <Sidebar
            data={data}
            isCollapsed={false}
            onToggle={toggleSidebar}
            className={cn('hidden', fullClass)}
          />
        ) : null}
      </div>

      {/* Phones: nothing inside may widen the page past the screen (it would zoom out and shift the tab bar). */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col max-md:overflow-x-clip md:min-h-0">
        <TopBar
          data={data}
          onOpenSearch={() => setIsSearchOpen(true)}
          onLogOut={() => openLogOut('account')}
        />
        {pushedPage || pageHeader ? (
          <MobileTopBar
            kind="page"
            title={mobileTitle}
            backHref={pageHeader?.backHref ?? SHELL_ROUTES.home}
            trailing={pushedPage ? undefined : storedHeader?.trailing}
            onTitleClick={pushedPage ? undefined : storedHeader?.onTitleClick}
            titleIntent={pushedPage ? undefined : storedHeader?.titleIntent}
          />
        ) : (
          <MobileTopBar
            kind="home"
            title={mobileTitle}
            searchHref={tabHeader?.searchHref}
            searchLabel={tabHeader?.searchLabel}
            data={data}
            onOpenAccount={() => setIsAccountOpen(true)}
          />
        )}
        {/* Phones: room for the fixed top bar (56px). */}
        <div aria-hidden className="h-14 shrink-0 md:hidden" />

        <main
          id="main"
          className={cn(
            'scrollbar-none flex flex-1 flex-col md:min-h-0 md:overflow-y-auto md:overscroll-y-none md:p-6 lg:px-8 lg:pt-2 lg:pb-8',
            pushedPage ? 'max-md:p-0' : 'p-4',
          )}
        >
          {/* A page marked data-fill-height (Find partners) fits here and scrolls inside. */}
          <div className="flex w-full flex-1 flex-col gap-4 md:gap-6 md:has-[[data-fill-height]]:min-h-0">
            {/* One banner at a time: offline, then a decision notice, then the rest. */}
            {pushedPage ? null : <ModerationBanner isHidden={!isOnline} />}
            {pushedPage ? null : (
              <ShellBanner
                data={data}
                isEmailVerified={isEmailVerified}
                hasAccountNotice={hasAccountNotice && isOnline}
              />
            )}
            {/* Push and install invitations: at once, alongside the banners above (not offline). */}
            {pushedPage ? null : <AppPromptBanner isHeld={!isOnline} />}
            {children}
          </div>
        </main>

        {hasTabBar ? (
          <>
            {/* Phones: room for the fixed tab bar (64px, its border and the home indicator). */}
            <div
              aria-hidden
              className="h-[calc(65px+env(safe-area-inset-bottom))] shrink-0 md:hidden"
            />
            <TabBar data={data} isMoreOpen={isMoreOpen} onOpenMore={() => setIsMoreOpen(true)} />
          </>
        ) : null}
      </div>

      <SidebarDrawer open={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} data={data} />
      <SearchPalette open={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <MoreSheet
        open={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        onLogOut={() => openLogOut('more')}
      />
      <UserSheet
        open={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        onLogOut={() => openLogOut('account')}
        data={data}
      />
      <LogOutDialog open={logOutFrom !== null} onClose={closeLogOut} />
    </div>
  );
}
