import type { Route } from 'next';

import { ROUTES } from '@/constants/routes';

import type { ShellIconName } from '../components/shell-icon';

/** Every destination the shell links to. Screens not built yet open the in-shell "Page not found". */
export const SHELL_ROUTES = {
  home: ROUTES.home,
  feed: '/feed' as Route,
  partners: '/partners' as Route,
  sessions: '/sessions' as Route,
  calendar: '/calendar' as Route,
  messages: '/messages' as Route,
  groups: '/groups' as Route,
  examDirectory: '/exams' as Route,
  myExams: '/my-exams' as Route,
  availability: '/availability' as Route,
  resources: '/resources' as Route,
  settings: '/settings' as Route,
  help: ROUTES.help,
  notifications: '/notifications' as Route,
  search: '/search' as Route,
  profile: '/profile' as Route,
  /** Plan & billing lives in Settings; comparing plans and checkout open full width. */
  subscription: '/settings/plan-and-billing' as Route,
  plans: '/settings/plan-and-billing/plans' as Route,
  checkout: '/settings/plan-and-billing/checkout' as Route,
} as const satisfies Record<string, Route>;

/** New session, with this partner already invited when there is one (`?with=`). */
export function newSessionHref(partnerId?: string | null): Route {
  const base = `${SHELL_ROUTES.sessions}/new`;
  return (partnerId ? `${base}?with=${encodeURIComponent(partnerId)}` : base) as Route;
}

export type NavId =
  | 'home'
  | 'feed'
  | 'partners'
  | 'sessions'
  | 'calendar'
  | 'messages'
  | 'groups'
  | 'examDirectory'
  | 'myExams'
  | 'availability'
  | 'resources'
  | 'account'
  | 'settings'
  | 'help';

/** Count shown on a link: pending session requests, unread messages. */
export type BadgeSource = 'sessionRequests' | 'unreadMessages';

export type NavItem = {
  id: NavId;
  href: Route;
  icon: ShellIconName;
  badge?: BadgeSource;
  /** Other pages that belong to this link (Account covers Settings and Help). */
  alsoActiveOn?: readonly Route[];
};

export type NavGroup = {
  id: 'main' | 'study' | 'others';
  /** "Others" has no visible heading. */
  hasHeading: boolean;
  items: readonly NavItem[];
};

const item = (
  id: Exclude<NavId, 'account'>,
  icon: ShellIconName,
  badge?: BadgeSource,
): NavItem => ({
  id,
  href: SHELL_ROUTES[id],
  icon,
  ...(badge ? { badge } : {}),
});

/** Sidebar navigation (design 04 · Layout Patterns, navigation map). */
export const MAIN_GROUP: NavGroup = {
  id: 'main',
  hasHeading: true,
  items: [
    item('home', 'home'),
    item('feed', 'feed'),
    item('partners', 'search-user'),
    item('sessions', 'video', 'sessionRequests'),
    item('calendar', 'calendar'),
    item('messages', 'message', 'unreadMessages'),
    item('groups', 'groups'),
    item('examDirectory', 'search'),
  ],
};

export const STUDY_GROUP: NavGroup = {
  id: 'study',
  hasHeading: true,
  items: [item('myExams', 'book'), item('availability', 'clock'), item('resources', 'folder')],
};

/** Account opens your profile; Settings and Help are reached from there and stay under it. */
const ACCOUNT_ITEM: NavItem = {
  id: 'account',
  href: SHELL_ROUTES.profile,
  icon: 'user',
  alsoActiveOn: [SHELL_ROUTES.settings, SHELL_ROUTES.help],
};

export const OTHERS_GROUP: NavGroup = {
  id: 'others',
  hasHeading: false,
  items: [ACCOUNT_ITEM],
};

/** The link is the current page, or one of the pages it covers. */
export function isNavItemActive(pathname: string, navItem: NavItem): boolean {
  return [navItem.href, ...(navItem.alsoActiveOn ?? [])].some((href) =>
    isActivePath(pathname, href),
  );
}

export type TabItem = NavItem & { id: 'home' | 'partners' | 'sessions' | 'feed' | 'messages' };

/** Phones: Home, Partners, Sessions, Feed and Messages; "More" opens a sheet with everything else. */
export const TAB_ITEMS: readonly TabItem[] = [
  { ...item('home', 'home'), id: 'home' },
  { ...item('partners', 'search-user'), id: 'partners' },
  { ...item('sessions', 'video'), id: 'sessions' },
  { ...item('feed', 'feed'), id: 'feed' },
  { ...item('messages', 'message', 'unreadMessages'), id: 'messages' },
];

/** Shortcuts at the top of the phone "More" sheet. */
export const MORE_SHORTCUTS: readonly NavItem[] = [
  item('calendar', 'calendar'),
  item('groups', 'groups'),
  item('examDirectory', 'search'),
  item('myExams', 'book'),
  item('availability', 'clock'),
  item('resources', 'folder'),
];

/** Whether a link belongs to the current page (its own path or anything below it). */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The navigation entry for the current page, used for the phone top bar title. */
export function navIdForPath(pathname: string): NavId | null {
  const all = [
    ...MAIN_GROUP.items,
    ...STUDY_GROUP.items,
    ...OTHERS_GROUP.items,
    item('settings', 'settings'),
    item('help', 'help'),
  ];
  return all.find((entry) => isActivePath(pathname, entry.href))?.id ?? null;
}
