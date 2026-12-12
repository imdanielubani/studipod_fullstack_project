'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { SEARCH_MAX, SEARCH_MIN, type SearchMatch } from '../api';
import { messagesApi } from './use-messages';

/** Typing pauses this long before the API is asked. */
export const SEARCH_DEBOUNCE_MS = 300;

export type MessageSearch = {
  /** Matches so far, newest first (empty while the words are too short). */
  matches: readonly SearchMatch[];
  isSearching: boolean;
  isError: boolean;
  /** The words are shorter than the API searches for. */
  isTooShort: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
};

function useDebounced(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * Search every conversation's messages through the API (live Messages only): 2 to 100
 * characters, 20 matches at a time, newest first.
 */
export function useMessageSearch(query: string, isEnabled: boolean): MessageSearch {
  const words = useDebounced(query.trim().slice(0, SEARCH_MAX), SEARCH_DEBOUNCE_MS);
  const isTooShort = words.length < SEARCH_MIN;
  const search = useInfiniteQuery({
    // Its own key: the many reloads of Messages (every read, send, event) don't search again.
    queryKey: ['messages-search', words] as const,
    queryFn: async ({ pageParam }) =>
      (await messagesApi()).search(words, pageParam ? { before: pageParam } : {}),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? (last.items.at(-1)?.message.id ?? null) : null),
    enabled: isEnabled && !isTooShort,
    staleTime: 30_000,
    retry: 1,
  });
  const isWaiting = query.trim().slice(0, SEARCH_MAX) !== words;
  return {
    matches: isTooShort ? [] : (search.data?.pages.flatMap((page) => page.items) ?? []),
    isSearching: !isTooShort && (isWaiting || search.isPending),
    isError: !isTooShort && search.isError,
    isTooShort,
    hasMore: search.hasNextPage,
    isLoadingMore: search.isFetchingNextPage,
    loadMore: () => void search.fetchNextPage(),
    retry: () => void search.refetch(),
  };
}
