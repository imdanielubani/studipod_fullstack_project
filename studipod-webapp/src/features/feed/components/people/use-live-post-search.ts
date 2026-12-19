'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  loadSearchApi,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type RemoteSearchItem,
} from '@/features/app-shell/api/search-api';
import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';

import { screenId, toneFor } from '../../api/adapt';
import { useFeedStore } from '../../lib/feed-store';
import type { FeedTone } from '../../lib/types';

/** Typing pauses this long before posts are looked up (as for people). */
export const POST_SEARCH_DELAY_MS = 250;
/** Posts per page: the most the server gives at once. */
export const POST_SEARCH_PAGE = 20;
const STALE_MS = 30_000;

/** A post or reel found by the server's search (`GET /v1/search?types=posts`). */
export type LivePostResult = {
  id: string;
  kind: 'post' | 'reel';
  /** The caption as one line, cut around what matched; empty without a caption. */
  caption: string;
  author: {
    id: string;
    name: string;
    initials: string;
    tone: FeedTone;
    photoUrl: string | null;
  };
  thumbnailUrl: string | null;
  /** When it was shared (ISO); null when the server didn't say. */
  postedAt: string | null;
};

export type LivePostSearch = {
  posts: readonly LivePostResult[];
  /** The first page is on its way. */
  isLoading: boolean;
  isError: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  /** The next page couldn't be loaded (the posts so far stay). */
  isMoreError: boolean;
  loadMore: () => void;
  retry: () => void;
};

export const feedPostSearchKey = (q: string) => ['search', 'feed-posts', q] as const;

export function toLivePost(item: RemoteSearchItem): LivePostResult {
  const authorId = item.authorId ?? '';
  return {
    id: item.id,
    kind: item.kind === 'reel' ? 'reel' : 'post',
    caption: item.title,
    author: {
      id: authorId ? screenId(authorId) : '',
      name: item.subtitle ?? '',
      initials: item.initials ?? '',
      tone: toneFor(authorId || item.id),
      photoUrl: item.photoUrl,
    },
    thumbnailUrl: item.thumbnailUrl ?? null,
    postedAt: item.createdAt ?? null,
  };
}

/**
 * Posts and reels the server finds by caption or author (every post the candidate could
 * open, not only those loaded on screen), newest first within each match, 20 at a time.
 * Asked once 2 characters are typed; people blocked or posts hidden or deleted during this
 * visit are left out at once.
 */
export function useLivePostSearch(text: string, enabled: boolean): LivePostSearch {
  const blocked = useFeedStore((state) => state.blocked);
  const hidden = useFeedStore((state) => state.hidden);
  const deleted = useFeedStore((state) => state.deleted);
  const q = useDebouncedValue(text.trim().slice(0, SEARCH_MAX_LENGTH), POST_SEARCH_DELAY_MS);
  const asked = enabled && q.length >= SEARCH_MIN_LENGTH ? q : '';
  const search = useInfiniteQuery({
    queryKey: feedPostSearchKey(asked),
    queryFn: ({ pageParam, signal }) =>
      loadSearchApi().search(
        {
          q: asked,
          types: ['posts'],
          limit: POST_SEARCH_PAGE,
          ...(pageParam === undefined ? {} : { cursor: pageParam }),
        },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.sections[0]?.nextCursor ?? undefined,
    enabled: asked !== '',
    staleTime: STALE_MS,
    // A failed search offers Try again rather than retrying on its own.
    retry: false,
  });
  const posts = useMemo(() => {
    if (asked === '') return [];
    const seen = new Set<string>();
    return (search.data?.pages ?? [])
      .flatMap((page) => page.sections.flatMap((section) => section.items))
      .map(toLivePost)
      .filter((post) => {
        if (seen.has(post.id)) return false;
        seen.add(post.id);
        return !blocked[post.author.id] && !hidden[post.id] && !deleted[post.id];
      });
  }, [asked, search.data, blocked, hidden, deleted]);
  const typed = text.trim().slice(0, SEARCH_MAX_LENGTH);
  const isWaiting = enabled && typed.length >= SEARCH_MIN_LENGTH && q !== typed;
  return {
    posts,
    isLoading: isWaiting || (asked !== '' && search.isPending),
    isError: asked !== '' && search.isError && !search.data,
    hasMore: asked !== '' && search.hasNextPage,
    isLoadingMore: search.isFetchingNextPage,
    isMoreError: search.isFetchNextPageError,
    loadMore: () => void search.fetchNextPage(),
    retry: () => void search.refetch(),
  };
}
