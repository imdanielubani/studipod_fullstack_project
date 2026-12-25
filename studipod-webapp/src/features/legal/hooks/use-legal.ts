'use client';

import { useQuery } from '@tanstack/react-query';

import { ApiError } from '@/lib/api/api-error';

import { loadLegalApi, type LegalDocumentKey } from '../api';

export const legalKeys = {
  all: ['legal'] as const,
  list: () => [...legalKeys.all, 'list'] as const,
  document: (key: LegalDocumentKey) => [...legalKeys.all, 'document', key] as const,
};

/** Legal texts change rarely; the API also lets the browser keep them for a minute. */
const STALE_MS = 5 * 60_000;

/** One more try after a network hiccup; a document that isn't published isn't asked again. */
const retryOnce = (failures: number, error: unknown) =>
  failures < 1 && !(error instanceof ApiError && error.status === 404);

/** Every published document with its version and when it was last updated. */
export function useLegalDocuments() {
  return useQuery({
    queryKey: legalKeys.list(),
    queryFn: async () => (await loadLegalApi()).list(),
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}

/** One published document with its text. */
export function useLegalDocument(key: LegalDocumentKey) {
  return useQuery({
    queryKey: legalKeys.document(key),
    queryFn: async () => (await loadLegalApi()).get(key),
    staleTime: STALE_MS,
    retry: retryOnce,
  });
}
