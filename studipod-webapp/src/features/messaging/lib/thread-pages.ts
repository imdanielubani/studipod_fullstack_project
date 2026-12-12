import type { MessagesApi, MessagesPage } from '../api';

import type { ThreadItem } from './sample-messages';

/** Messages per page: the newest page here, older pages from "Load older messages". */
export const MESSAGES_PAGE_SIZE = 50;
/** Older messages reloaded per request when the thread is checked again (the API's most). */
export const REFRESH_PAGE_SIZE = 100;
/** Requests one check may make: older pages past this keep what they showed. */
export const REFRESH_MAX_REQUESTS = 20;

/** When the oldest message the API sent for this thread was written; null when none. */
export function oldestLoadedAt(items: readonly ThreadItem[]): number | null {
  const times = items.flatMap((item) =>
    item.kind === 'text' && item.isPending !== true && item.status !== 'failed' && item.at
      ? [item.at]
      : [],
  );
  return times.length > 0 ? Math.min(...times) : null;
}

/**
 * A thread checked again: the newest page, then older pages back to `since` (the oldest
 * message already shown), so edits, deletes and reactions on older messages show too.
 */
export async function loadThread(
  api: MessagesApi,
  id: string,
  since: number | null,
): Promise<MessagesPage> {
  const newest = await api.messages(id, { limit: MESSAGES_PAGE_SIZE });
  let items = newest.items;
  let hasMore = newest.hasMore;
  for (
    let requests = 1;
    hasMore && since !== null && requests < REFRESH_MAX_REQUESTS;
    requests += 1
  ) {
    const oldest = items[0];
    if (!oldest || Date.parse(oldest.at) <= since) break;
    const older = await api.messages(id, { before: oldest.id, limit: REFRESH_PAGE_SIZE });
    items = [...older.items, ...items];
    hasMore = older.hasMore;
  }
  return { items, hasMore };
}
