import type { Prisma } from '../../database/prisma/generated/client';
import type { FeedViewer } from './feed-context.service';

// Who may see whose stories, and the order of the circles at the top of the Feed. Pure
// functions, so the rules are tested without a database.

/**
 * Stories are for study partners only: the owner sees their own, and a partner sees theirs
 * unless either blocked the other.
 */
export function canSeeStoriesOf(viewer: FeedViewer, ownerId: string): boolean {
  if (ownerId === viewer.id) return true;
  return viewer.partnerIds.has(ownerId) && !viewer.blockedIds.includes(ownerId);
}

/**
 * People whose stories go in the viewer's tray: their partners, leaving out blocks either
 * way and partners they muted or unfollowed in the Feed. Their profiles still show them.
 */
export function trayOwnersOf(viewer: FeedViewer): string[] {
  const hidden = new Set([...viewer.blockedIds, ...viewer.mutedIds, ...viewer.unfollowedIds]);
  return [...viewer.partnerIds].filter((id) => !hidden.has(id));
}

/** Stories anyone can still see: live, not run out, from an active account. */
export function activeStories(now: Date): Prisma.FeedStoryWhereInput {
  return { status: 'LIVE', expiresAt: { gt: now }, owner: { status: 'ACTIVE' } };
}

/** One circle in the tray, before the person's details are added. */
export interface TrayGroup {
  readonly ownerId: string;
  readonly storyCount: number;
  readonly unseenCount: number;
  /** When their newest story was shared. */
  readonly latestAt: Date;
}

/** Groups stories (oldest first) by owner, counting the ones the viewer hasn't opened. */
export function groupByOwner(
  rows: readonly { ownerId: string; createdAt: Date; isSeen: boolean }[],
): TrayGroup[] {
  const groups = new Map<string, TrayGroup>();
  for (const row of rows) {
    const current = groups.get(row.ownerId);
    groups.set(row.ownerId, {
      ownerId: row.ownerId,
      storyCount: (current?.storyCount ?? 0) + 1,
      unseenCount: (current?.unseenCount ?? 0) + (row.isSeen ? 0 : 1),
      latestAt:
        current && current.latestAt.getTime() > row.createdAt.getTime()
          ? current.latestAt
          : row.createdAt,
    });
  }
  return [...groups.values()];
}

/** Partners with stories they haven't seen first, then the newest story first. */
export function trayOrder(groups: readonly TrayGroup[]): TrayGroup[] {
  return [...groups].sort((a, b) => {
    const aUnseen = a.unseenCount > 0;
    const bUnseen = b.unseenCount > 0;
    if (aUnseen !== bUnseen) return aUnseen ? -1 : 1;
    const byTime = b.latestAt.getTime() - a.latestAt.getTime();
    return byTime !== 0 ? byTime : a.ownerId.localeCompare(b.ownerId);
  });
}
