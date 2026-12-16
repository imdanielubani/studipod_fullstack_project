import type { InfiniteData } from '@tanstack/react-query';

import type { NotificationsPage, NotificationView } from '../api';

export type Feed = InfiniteData<NotificationsPage>;

/** Every loaded notification, newest first, without repeats across pages. */
export function feedItems(feed: Feed | undefined): NotificationView[] {
  if (!feed) return [];
  const seen = new Set<string>();
  const items: NotificationView[] = [];
  for (const page of feed.pages) {
    for (const item of page.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return items;
}

/** A copy of the feed with these notifications read (all of them without ids). */
export function markFeedRead(feed: Feed | undefined, ids?: readonly string[]): Feed | undefined {
  if (!feed) return feed;
  const chosen = ids ? new Set(ids) : null;
  return {
    ...feed,
    pages: feed.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        item.isUnread && (!chosen || chosen.has(item.id)) ? { ...item, isUnread: false } : item,
      ),
    })),
  };
}

/** How many of these ids are still unread in the feed. */
export function unreadAmong(feed: Feed | undefined, ids: readonly string[]): number {
  const chosen = new Set(ids);
  return feedItems(feed).filter((item) => item.isUnread && chosen.has(item.id)).length;
}

/**
 * A copy of the feed without these notifications. Each page's unread count drops by the
 * unread ones removed, so the bell (which follows the newest page's count) doesn't bounce
 * back up before the API answers again.
 */
export function removeFromFeed(feed: Feed | undefined, ids: readonly string[]): Feed | undefined {
  if (!feed) return feed;
  const chosen = new Set(ids);
  const removedUnread = unreadAmong(feed, ids);
  return {
    ...feed,
    pages: feed.pages.map((page) => ({
      ...page,
      items: page.items.filter((item) => !chosen.has(item.id)),
      unreadCount: Math.max(0, page.unreadCount - removedUnread),
    })),
  };
}

/**
 * The unread count to show while some notifications wait to be deleted (Undo still possible,
 * or the request running): the API's count without the unread ones among them that are
 * still in the list. Once a delete is done the row leaves the list and the API's count
 * already leaves it out, so nothing is taken off twice.
 */
export function unreadWithoutPending(
  unread: number | null,
  feed: Feed | undefined,
  pendingIds: readonly string[],
): number | null {
  if (unread === null) return null;
  if (pendingIds.length === 0) return unread;
  return Math.max(0, unread - unreadAmong(feed, pendingIds));
}

/**
 * A copy of the feed without the notifications "Clear all" removes: every one created at or
 * before `upTo` (all of them without it).
 */
export function clearFeedUpTo(feed: Feed | undefined, upTo?: string): Feed | undefined {
  if (!feed) return feed;
  const limit = upTo ? Date.parse(upTo) : Number.POSITIVE_INFINITY;
  return {
    ...feed,
    pages: feed.pages.map((page) => ({
      ...page,
      items: page.items.filter((item) => Date.parse(item.createdAt) > limit),
    })),
  };
}

/**
 * When the newest loaded notification arrived: "Clear all" sends it, so one that arrives
 * while the popup is open is kept. Undefined while nothing is loaded.
 */
export function newestCreatedAt(feed: Feed | undefined): string | undefined {
  let newest: { at: number; iso: string } | undefined;
  for (const item of feedItems(feed)) {
    const at = Date.parse(item.createdAt);
    if (!newest || at > newest.at) newest = { at, iso: item.createdAt };
  }
  return newest?.iso;
}
