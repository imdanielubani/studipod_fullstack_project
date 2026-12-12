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
