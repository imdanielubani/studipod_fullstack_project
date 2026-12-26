'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  useQueryPrefetchOnIntent,
  type IntentHandlers,
} from '@/features/app-shell/hooks/use-prefetch-on-intent';

import { shareChatsOptions } from '../components/post/share-recipients';
import { ME_ID } from '../lib/feed-people';
import {
  commentsOptions,
  connectionsPagesOptions,
  likersOptions,
  personPostsOptions,
} from './use-feed-queries';

/*
 * The Feed's popups load their list only once open. These start that load when the button
 * that opens them is touched, hovered or focused, with the popup's own query options, so it
 * usually opens on its data.
 */

/** A prefetch to run when the popup is about to open. */
function whenLive(run: (queryClient: QueryClient) => void) {
  return (queryClient: QueryClient) => run(queryClient);
}

/** Liked by: the first page of people who liked it. */
export function useLikersPrefetch(postId: string): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      void queryClient.prefetchInfiniteQuery(likersOptions(postId));
    },
    [postId],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

/** The comments sheet of a post or reel. */
export function useCommentsPrefetch(parentId: string): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      void queryClient.prefetchQuery(commentsOptions(parentId));
    },
    [parentId],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

const prefetchShareChats = whenLive(
  (queryClient) => void queryClient.prefetchQuery(shareChatsOptions()),
);

/** Share: the chats it can be sent to. */
export function useSharePrefetch(): IntentHandlers {
  return useQueryPrefetchOnIntent(prefetchShareChats);
}

/** Followers or Following popup: its first page. */
export function useConnectionsPrefetch(
  personId: string,
  list: 'followers' | 'following',
): IntentHandlers {
  const prefetch = useCallback(
    (queryClient: QueryClient) => {
      void queryClient.prefetchInfiniteQuery(connectionsPagesOptions(personId, list));
    },
    [personId, list],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

const prefetchMyPosts = whenLive(
  (queryClient) => void queryClient.prefetchInfiniteQuery(personPostsOptions(ME_ID)),
);

/** New collection and Edit collection: your posts to pick from. */
export function useMyPostsPrefetch(): IntentHandlers {
  return useQueryPrefetchOnIntent(prefetchMyPosts);
}
