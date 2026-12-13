import { ROUTES } from '@/constants/routes';
import {
  settingsHref,
  SETTINGS_ROOT,
  type SettingsSection,
} from '@/features/settings/lib/sections';

/**
 * Settings pages that stay open before onboarding is finished: the account itself (who they
 * are, signing in, standing), their data, deleting or deactivating the account, and the
 * legal pages. Profile, location and preference pages wait until set-up is done.
 */
const OPEN_SETTINGS: readonly SettingsSection[] = [
  'personal',
  'security',
  'connected',
  'standing',
  'data',
  'delete',
  'terms',
];

function isAtOrUnder(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

/**
 * Whether an app page can be opened while onboarding is still to finish. Everything else
 * under the app shell leads back to onboarding. Help & support and the account settings
 * stay open, so the candidate can get help, or delete or deactivate their account.
 */
export function isOpenDuringOnboarding(pathname: string): boolean {
  if (isAtOrUnder(pathname, ROUTES.help)) return true;
  // The Settings page itself: Personal information on tablet and desktop, the menu on phones.
  if (pathname === SETTINGS_ROOT) return true;
  return OPEN_SETTINGS.some((section) => isAtOrUnder(pathname, settingsHref(section)));
}
