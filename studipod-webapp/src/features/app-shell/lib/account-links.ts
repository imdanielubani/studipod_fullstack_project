import type { Route } from 'next';

import { SHELL_ROUTES } from './navigation';
import type { ShellIconName } from '../components/shell-icon';

export type AccountLink = {
  id: 'profile' | 'myExams' | 'subscription' | 'settings' | 'help';
  href: Route;
  icon: ShellIconName;
};

/** User menu (desktop and tablet dropdown). Log out follows, after a divider. */
export const USER_MENU_LINKS: readonly AccountLink[] = [
  { id: 'profile', href: SHELL_ROUTES.profile, icon: 'user' },
  { id: 'myExams', href: SHELL_ROUTES.myExams, icon: 'book' },
  { id: 'subscription', href: SHELL_ROUTES.subscription, icon: 'card' },
  { id: 'settings', href: SHELL_ROUTES.settings, icon: 'settings' },
  { id: 'help', href: SHELL_ROUTES.help, icon: 'help' },
];

/** Phone account sheet (opened from the avatar): no Help, which lives in More. */
export const USER_SHEET_LINKS: readonly AccountLink[] = USER_MENU_LINKS.filter(
  (link) => link.id !== 'help',
);

/** Rows under the shortcuts in the phone "More" sheet: Account (your profile) first. Log out follows. */
export const MORE_SHEET_LINKS: readonly AccountLink[] = [
  { id: 'profile', href: SHELL_ROUTES.profile, icon: 'user' },
  { id: 'subscription', href: SHELL_ROUTES.subscription, icon: 'card' },
  { id: 'settings', href: SHELL_ROUTES.settings, icon: 'settings' },
  { id: 'help', href: SHELL_ROUTES.help, icon: 'help' },
];
