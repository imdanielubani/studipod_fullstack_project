/**
 * Pull to refresh on touch screens (phones and tablets): pulling down from the top of any
 * page reloads the app. Browsers' own pull to refresh can't run in the app: phones switch
 * the page's bounce off, the tablet and desktop page area scrolls inside its own box, and
 * the installed app has no browser controls at all.
 */

/** How far the indicator can travel, in px. */
export const PULL_MAX = 112;
/** Pull at least this far (after resistance) and let go to refresh. */
export const PULL_TRIGGER = 72;
/** The finger moves this far before the gesture counts as a pull or a scroll. */
export const PULL_SLOP = 6;
/** The finger travels twice as far as the indicator, so the pull feels weighted. */
const RESISTANCE = 0.5;

/** The indicator's travel for a finger moved `dy` px down (nothing when moved up). */
export function pullDistance(dy: number): number {
  if (dy <= 0) return 0;
  return Math.min(PULL_MAX, dy * RESISTANCE);
}

/**
 * Places a pull never starts: popups, sheets and full-screen viewers (their own gestures),
 * fields, and anything marked `data-no-pull-refresh`.
 */
const BLOCKED =
  'dialog, [role="dialog"], [aria-modal="true"], [role="menu"], input, textarea, select, [contenteditable="true"], [data-no-pull-refresh]';

export function isPullBlocked(target: Element | null): boolean {
  if (!target) return true;
  if (target.closest(BLOCKED)) return true;
  // Typing: the keyboard is open, and a reload would lose what was written.
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  return active.matches('input, textarea, select') || active.isContentEditable === true;
}

/** Whether the page, and every box around the finger that scrolls, is at its very top. */
export function isScrolledToTop(target: Element | null): boolean {
  for (let element = target; element; element = element.parentElement) {
    if (element.scrollTop > 0) return false;
  }
  return (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;
}

/** Reloads the app; a reload lands on the app icon while the session is restored. */
export function reloadApp(): void {
  window.location.reload();
}
