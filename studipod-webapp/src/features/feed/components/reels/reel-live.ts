'use client';

import { usePartnerReelsQuery, useReelsQuery } from '../../hooks/use-feed-queries';
import { feedPerson, ME_ID } from '../../lib/feed-people';
import type { FeedReel } from '../../lib/types';
import type { PartnerReelGroup, ReelsTab } from './reel-data';

/**
 * Which reels the Reels page and Partner reels show, from studipod-backend.
 */

export type ReelsLoad = {
  status: 'loading' | 'error' | 'ready';
  retry: () => void;
};

/** Reels from the API in Partner reels order: yours first (oldest first), then partners. */
export function liveGroups(
  mine: readonly FeedReel[],
  groups: readonly PartnerReelGroup[],
): readonly PartnerReelGroup[] {
  const own = mine.length ? [{ person: feedPerson(ME_ID), reels: [...mine].reverse() }] : [];
  return [...own, ...groups.filter((group) => group.reels.length > 0)];
}

export function usePartnerGroups(): ReelsLoad & { groups: readonly PartnerReelGroup[] } {
  const query = usePartnerReelsQuery();
  const retry = () => void query.refetch();
  if (query.isPending) return { groups: [], status: 'loading', retry };
  if (query.isError && !query.data) return { groups: [], status: 'error', retry };
  return {
    groups: liveGroups(query.data?.mine ?? [], query.data?.groups ?? []),
    status: 'ready',
    retry,
  };
}

/** A tab's reels; more load as the last few come up. */
export function useTabReels(tab: ReelsTab): ReelsLoad & {
  reels: readonly FeedReel[];
  loadMoreNear: (index: number) => void;
} {
  const query = useReelsQuery(tab);
  const retry = () => void query.refetch();
  const reels = query.data?.pages.flatMap((page) => page.reels) ?? [];
  const loadMoreNear = (index: number) => {
    if (index >= reels.length - 3 && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  };
  if (query.isPending) return { reels, status: 'loading', retry, loadMoreNear };
  if (query.isError && !query.data) return { reels, status: 'error', retry, loadMoreNear };
  return { reels, status: 'ready', retry, loadMoreNear };
}
