import type { Route } from 'next';
import { useLayoutEffect, type ReactNode } from 'react';
import { create } from 'zustand';

import type { IntentHandlers } from '../hooks/use-prefetch-on-intent';

import { SHELL_ROUTES } from './navigation';

export type PhonePageHeader = {
  title: string;
  /** Where Back goes when there is no in-app history to return to. */
  backHref: Route;
  /** List pages keep the tab bar; detail pages are full-screen with their own actions. */
  hasTabBar: boolean;
  /** An action at the right of the bar (a conversation's ⋯); otherwise a spacer. */
  trailing?: ReactNode;
  /** Makes the title a button (a group chat's name opens Group info). */
  onTitleClick?: () => void;
  /** Starts loading what the title button opens when it is touched or focused. */
  titleIntent?: IntentHandlers;
  /**
   * A tab page (the Feed) keeps the tab-page bar (app icon, title, Search, Notifications and
   * the avatar) and only names itself and where its Search goes; `backHref` is then unused.
   */
  isTabPage?: boolean;
  /** Where Search in a tab page's bar goes (the Feed searches the Feed). */
  searchHref?: Route;
  /** The name of that Search ("Search the Feed"). */
  searchLabel?: string;
};

/**
 * Pages whose phone bar is known from the path alone, so the server render and route
 * loading states already show Back (and the tab bar or not). The title can come later.
 */
export function phoneHeaderForPath(pathname: string): Omit<PhonePageHeader, 'title'> | null {
  if (pathname === SHELL_ROUTES.myExams) return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  if (pathname.startsWith(`${SHELL_ROUTES.myExams}/`)) {
    return { backHref: SHELL_ROUTES.myExams, hasTabBar: false };
  }
  if (pathname === SHELL_ROUTES.examDirectory) {
    return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  }
  if (pathname.startsWith(`${SHELL_ROUTES.examDirectory}/`)) {
    return { backHref: SHELL_ROUTES.examDirectory, hasTabBar: true };
  }
  // Settings and Help: the menu and the Help page keep the tab bar; each page under them
  // is pushed over it, with Back to its list.
  if (pathname === SHELL_ROUTES.settings || pathname === SHELL_ROUTES.help) {
    return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  }
  const terms = `${SHELL_ROUTES.settings}/terms`;
  if (pathname.startsWith(`${terms}/`)) return { backHref: terms as Route, hasTabBar: false };
  if (pathname.startsWith(`${SHELL_ROUTES.settings}/`)) {
    return { backHref: SHELL_ROUTES.settings, hasTabBar: false };
  }
  if (pathname.startsWith(`${SHELL_ROUTES.help}/`)) {
    return { backHref: SHELL_ROUTES.help, hasTabBar: false };
  }
  // Calendar is reached from More: Back to Home, with the tab bar. Sync calendar is pushed
  // over it, with Back to Calendar.
  if (pathname === SHELL_ROUTES.calendar) return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  if (pathname.startsWith(`${SHELL_ROUTES.calendar}/`)) {
    return { backHref: SHELL_ROUTES.calendar, hasTabBar: false };
  }
  // A session's details and New session open full-screen over Sessions, with Back to it.
  if (pathname.startsWith(`${SHELL_ROUTES.sessions}/`)) {
    return { backHref: SHELL_ROUTES.sessions, hasTabBar: false };
  }
  // Groups is reached from More: Back to Home, with the tab bar. A group's page opens
  // full-screen over Groups, with Back to it.
  if (pathname === SHELL_ROUTES.groups) return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  if (pathname.startsWith(`${SHELL_ROUTES.groups}/`)) {
    return { backHref: SHELL_ROUTES.groups, hasTabBar: false };
  }
  // Resources is reached from More: Back to Home, with the tab bar. A resource's page opens
  // full-screen over the library, with Back to it.
  if (pathname === SHELL_ROUTES.resources) {
    return { backHref: SHELL_ROUTES.home, hasTabBar: true };
  }
  if (pathname.startsWith(`${SHELL_ROUTES.resources}/`)) {
    return { backHref: SHELL_ROUTES.resources, hasTabBar: false };
  }
  // The Feed is a tab page: the tab-page bar (app icon, Notifications, the avatar). Its search
  // and Suggested for you keep the tab bar; reels and a post open full-screen over it, with
  // Back to the Feed. Other people's profiles keep the tab bar too.
  if (pathname === '/feed/search' || pathname === '/feed/suggested') {
    return { backHref: SHELL_ROUTES.feed, hasTabBar: true };
  }
  if (pathname.startsWith(`${SHELL_ROUTES.feed}/`)) {
    return { backHref: SHELL_ROUTES.feed, hasTabBar: false };
  }
  if (pathname.startsWith('/people/')) return { backHref: SHELL_ROUTES.feed, hasTabBar: true };
  // A conversation opens full-screen over Messages, its composer where the tab bar was.
  if (pathname.startsWith(`${SHELL_ROUTES.messages}/`)) {
    return { backHref: SHELL_ROUTES.messages, hasTabBar: false };
  }
  return null;
}

export const usePageHeaderStore = create<{ header: PhonePageHeader | null }>(() => ({
  header: null,
}));

/**
 * Gives a page the phone "pushed page" top bar (Back and a title) instead of the tab-page
 * bar. Set before paint, and cleared when the page leaves.
 */
export function usePhonePageHeader({
  title,
  backHref,
  hasTabBar,
  trailing,
  onTitleClick,
  titleIntent,
  isTabPage,
  searchHref,
  searchLabel,
}: PhonePageHeader): void {
  useLayoutEffect(() => {
    usePageHeaderStore.setState({
      header: {
        title,
        backHref,
        hasTabBar,
        trailing,
        onTitleClick,
        titleIntent,
        isTabPage,
        searchHref,
        searchLabel,
      },
    });
  }, [
    title,
    backHref,
    hasTabBar,
    trailing,
    onTitleClick,
    titleIntent,
    isTabPage,
    searchHref,
    searchLabel,
  ]);
  useLayoutEffect(() => () => usePageHeaderStore.setState({ header: null }), []);
}
