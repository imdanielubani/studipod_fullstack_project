'use client';

import { isFeedLive } from '../../api';
import { usePartnerReelsQuery, useReelsQuery } from '../../hooks/use-feed-queries';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedReel } from '../../lib/types';
import { partnerReelGroups, reelsForTab, type PartnerReelGroup, type ReelsTab } from './reel-data';

/**
 * Which reels the Reels page and Partner reels show: the sample's (development and tests
 * without the API) or studipod-backend's.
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
  const isLive = isFeedLive();
  const query = usePartnerReelsQuery();
  if (!isLive) return { groups: partnerReelGroups(), status: 'ready', retry: () => undefined };
  const retry = () => void query.refetch();
  if (query.isPending) return { groups: [], status: 'loading', retry };
  if (query.isError && !query.data) return { groups: [], status: 'error', retry };
  return {
    groups: liveGroups(query.data?.mine ?? [], query.data?.groups ?? []),
    status: 'ready',
    retry,
  };
}

/** A tab's reels; with the API, more load as the last few come up. */
export function useTabReels(tab: ReelsTab): ReelsLoad & {
  reels: readonly FeedReel[];
  loadMoreNear: (index: number) => void;
} {
  const isLive = isFeedLive();
  const query = useReelsQuery(tab);
  if (!isLive) {
    return {
      reels: reelsForTab(tab),
      status: 'ready',
      retry: () => undefined,
      loadMoreNear: () => undefined,
    };
  }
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
