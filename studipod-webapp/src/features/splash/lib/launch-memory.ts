/**
 * Remembers that StudiPod has already opened in this tab (or this installed-app window), so
 * the splash shows only when the app opens. Moving between pages never reloads, and a reload
 * of a tab that already opened restores the session quietly instead of replaying the splash.
 * Per tab: a new tab, a new window or a fresh app launch starts with the splash again.
 * Only a yes/no flag is stored; nothing about the account.
 */
const LAUNCHED_KEY = 'studipod.app.launched';

export function hasLaunched(): boolean {
  try {
    return window.sessionStorage.getItem(LAUNCHED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLaunched(): void {
  try {
    window.sessionStorage.setItem(LAUNCHED_KEY, '1');
  } catch {
    // No storage: the splash simply shows on the next open.
  }
}
