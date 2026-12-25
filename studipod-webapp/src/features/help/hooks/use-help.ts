'use client';

import { useQuery } from '@tanstack/react-query';

import { ApiError } from '@/lib/api/api-error';

import { HELP_LIMITS, loadHelpApi } from '../api';

export const helpKeys = {
  all: ['help'] as const,
  topics: () => [...helpKeys.all, 'topics'] as const,
  article: (slug: string) => [...helpKeys.all, 'article', slug] as const,
  search: (query: string) => [...helpKeys.all, 'search', query] as const,
};

/** Help articles change rarely; the API also lets the browser keep them for a minute. */
const STALE_MS = 5 * 60_000;

/** One more try after a network hiccup; an article that isn't published isn't asked again. */
const retryOnce = (failures: number, error: unknown) =>
  failures < 1 && !(error instanceof ApiError && error.status === 404);

/** Every topic with its published articles. */
export function useHelpTopics() {
  return useQuery({
    queryKey: helpKeys.topics(),
    queryFn: async () => (await loadHelpApi()).topics(),
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

/** One published article with its text. */
export function useHelpArticle(slug: string) {
  return useQuery({
    queryKey: helpKeys.article(slug),
    queryFn: async () => (await loadHelpApi()).article(slug),
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

/** Articles matching a query (sent from two characters). */
export function useHelpSearch(query: string) {
  const trimmed = query.trim().slice(0, HELP_LIMITS.searchMax);
  return useQuery({
    queryKey: helpKeys.search(trimmed.toLocaleLowerCase()),
    queryFn: async () => (await loadHelpApi()).search(trimmed),
    enabled: trimmed.length >= HELP_LIMITS.searchMin,
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}
