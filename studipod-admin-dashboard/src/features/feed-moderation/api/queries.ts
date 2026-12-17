'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { maskEmail } from '@/features/authentication/lib/email';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

import type { FeedChange, FeedState } from './contract';
import { changeFeed, readFeed } from './store';

export const feedKeys = { all: ['feed-moderation'] as const };

/** Everything in the feed (local sample data for now). */
export function useFeed(enabled = true) {
  return useQuery({ queryKey: feedKeys.all, queryFn: readFeed, enabled, staleTime: Infinity });
}

/** Who is acting: their full name for the activity log and their masked email for codes. */
export function useFeedActor() {
  const administrator = useDisplayedSession().administrator;
  const fullName = administrator
    ? `${administrator.firstName} ${administrator.lastName}`.trim()
    : 'An administrator';
  return {
    fullName,
    maskedEmail: administrator ? maskEmail(administrator.email) : 'your work email',
  };
}

export function useFeedChange() {
  const queryClient = useQueryClient();
  const actor = useFeedActor();
  return useMutation({
    mutationFn: (change: FeedChange) => changeFeed(change, actor.fullName),
    onSuccess: (next: FeedState) => queryClient.setQueryData(feedKeys.all, next),
  });
}

/** Reported posts, reels, comments and photos plus held posts and reels: the sidebar count. */
export function waitingCount(state: FeedState): number {
  return (
    state.content.filter((item) => item.status === 'reported' || item.status === 'held').length +
    state.comments.filter((item) => item.status === 'reported').length +
    state.photos.filter((item) => item.status === 'reported').length
  );
}

export function useFeedWaitingCount(enabled: boolean): number {
  const feed = useFeed(enabled);
  return enabled && feed.data ? waitingCount(feed.data) : 0;
}
