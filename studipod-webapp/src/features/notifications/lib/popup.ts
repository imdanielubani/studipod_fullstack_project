import { safeNextPath } from '@/constants/routes';

import type { NotificationView } from '../api';

/** How many of the newest notifications are read to find the one that just arrived. */
export const POPUP_LOOKUP_LIMIT = 5;

/** The path part of an in-app link (`/messages/abc?x=1` → `/messages/abc`). */
function pathOf(href: string): string {
  return href.split(/[?#]/)[0] ?? href;
}

/**
 * Whether the candidate is already looking at what the notification is about: the
 * conversation it opens (a new message there shows in the conversation itself), or the
 * Notifications page, which lists it straight away.
 */
export function isAlreadyShown(pathname: string, href: string): boolean {
  if (pathname === '/notifications') return true;
  const target = pathOf(href);
  return target.startsWith('/messages/') && pathname === target;
}

/**
 * The pop-up for a notification that just arrived, or null when none should show: the tab is
 * hidden (the service worker's push covers that), it was already read, it is already on
 * screen, or its link isn't a path on this site.
 */
export function popupFor(
  notification: NotificationView | undefined,
  { pathname, isVisible }: { pathname: string; isVisible: boolean },
): { id: string; title: string; body: string; href: string } | null {
  if (!isVisible || !notification || !notification.isUnread) return null;
  const href = safeNextPath(notification.href);
  if (!href || isAlreadyShown(pathname, href)) return null;
  return { id: notification.id, title: notification.title, body: notification.body, href };
}
