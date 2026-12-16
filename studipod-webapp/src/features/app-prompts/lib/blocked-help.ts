import { isIosDevice } from './install-state';

/**
 * Which steps the "Notifications are blocked" card gives to allow them again: each browser
 * keeps the setting in a different place.
 */
export const BLOCKED_HELP_PLATFORMS = [
  'androidChrome',
  'iosHomeScreen',
  'desktopChromium',
  'firefox',
  'macSafari',
  'other',
] as const;
export type BlockedHelpPlatform = (typeof BLOCKED_HELP_PLATFORMS)[number];

type NavigatorLike = { userAgent: string; maxTouchPoints?: number };

/** Reads the browser from its User-Agent (only to choose the right steps). */
export function blockedHelpPlatformOf(nav: NavigatorLike | undefined): BlockedHelpPlatform {
  if (!nav) return 'other';
  const agent = nav.userAgent;
  // Every browser on iPhone and iPad: push only works in the Home Screen app there.
  if (isIosDevice(nav)) return 'iosHomeScreen';
  if (/Firefox\//.test(agent)) return 'firefox';
  if (/Android/i.test(agent)) return /Chrome\//.test(agent) ? 'androidChrome' : 'other';
  if (/Edg\/|Chrome\/|Chromium\//.test(agent)) return 'desktopChromium';
  if (/Macintosh/.test(agent) && /Safari\//.test(agent)) return 'macSafari';
  return 'other';
}
