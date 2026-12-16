/**
 * The number on StudiPod's app icon (Badging API): unread notifications. Installed apps on
 * desktop Chromium, Android (some launchers show a dot only), and iPhone and iPad Home Screen
 * apps once notifications are allowed. Browsers without it are left alone; it never throws.
 */

/** Badges show at most this; larger counts show as this number. */
export const APP_BADGE_MAX = 99;

type BadgeNavigator = {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

function badgeNavigator(): BadgeNavigator | null {
  return typeof navigator === 'undefined' ? null : (navigator as BadgeNavigator);
}

/** Whether this browser can put a number on the app icon. */
export function canBadgeApp(nav: BadgeNavigator | null = badgeNavigator()): boolean {
  return typeof nav?.setAppBadge === 'function' && typeof nav.clearAppBadge === 'function';
}

/** The count shown for `unread`: null clears it (nothing unread, or not known). */
export function appBadgeCount(unread: number | null): number | null {
  if (unread === null || !Number.isFinite(unread) || unread <= 0) return null;
  return Math.min(Math.floor(unread), APP_BADGE_MAX);
}

/** Shows `unread` on the app icon, or clears it at zero / unknown. */
export async function showAppBadge(
  unread: number | null,
  nav: BadgeNavigator | null = badgeNavigator(),
): Promise<void> {
  if (!nav || !canBadgeApp(nav)) return;
  const count = appBadgeCount(unread);
  try {
    if (count === null) await nav.clearAppBadge?.();
    else await nav.setAppBadge?.(count);
  } catch {
    // Not allowed here (for example notifications are off on iOS): nothing to show.
  }
}

/** Clears the number (log out). */
export function clearAppBadge(nav: BadgeNavigator | null = badgeNavigator()): Promise<void> {
  return showAppBadge(null, nav);
}
