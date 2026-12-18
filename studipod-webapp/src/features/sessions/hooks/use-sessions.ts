'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';

import { isApiError } from '@/lib/api/api-error';

import {
  loadSessionsApi,
  SESSIONS_ERROR_CODES,
  type FreeTimesQuery,
  type SessionsApi,
} from '../api';

export const sessionsKeys = {
  all: ['sessions'] as const,
  overview: ['sessions', 'overview'] as const,
  session: (id: string) => ['sessions', 'session', id] as const,
  freeTimes: (query: FreeTimesQuery) => ['sessions', 'free-times', query] as const,
};

export const SESSIONS_STALE_MS = 30_000;

export const sessionsApi = (): Promise<SessionsApi> => loadSessionsApi();

/** How often the app frame checks for new requests (the Sessions badge). */
export const SESSIONS_BADGE_REFRESH_MS = 60_000;

/**
 * Every session list, the booking rules and this week's allowance. `refetchEveryMs` keeps it
 * fresh while the page stays open (the sidebar badge).
 */
export function sessionsOverviewOptions() {
  return queryOptions({
    queryKey: sessionsKeys.overview,
    queryFn: async () => (await sessionsApi()).overview(),
    staleTime: SESSIONS_STALE_MS,
    retry: 1,
  });
}

export function useSessionsOverview({ refetchEveryMs }: { refetchEveryMs?: number } = {}) {
  return useQuery({
    ...sessionsOverviewOptions(),
    ...(refetchEveryMs ? { refetchInterval: refetchEveryMs } : {}),
  });
}

/** Times you and your partners are all free (New session, Suggest a new time). */
export function useFreeTimesQuery(query: FreeTimesQuery | null) {
  return useQuery({
    queryKey: sessionsKeys.freeTimes(query ?? { with: [], minutes: 0 }),
    queryFn: async () => (await sessionsApi()).freeTimes(query as FreeTimesQuery),
    staleTime: SESSIONS_STALE_MS,
    retry: 1,
    enabled: query !== null && query.with.length > 0,
  });
}

/** One session, checked every few seconds while `poll` is on (Practise now waiting). */
export function useSessionQuery(id: string | null, pollMs: number | false = false) {
  return useQuery({
    queryKey: sessionsKeys.session(id ?? ''),
    queryFn: async () => (await sessionsApi()).get(id ?? ''),
    enabled: id !== null,
    refetchInterval: pollMs,
    retry: 1,
  });
}

/** A Sessions error the screens explain in their own words. */
export type SessionsProblem =
  | { kind: 'weeklyLimit'; resetsAt: string | null }
  | { kind: 'restricted'; until: string | null }
  | { kind: 'tooEarly' }
  | { kind: 'alreadyDisputed' }
  | { kind: 'other'; reference: string | null };

function metaDate(meta: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = meta[key];
  return typeof value === 'string' ? value : null;
}

export function problemOf(error: unknown): SessionsProblem {
  if (!isApiError(error)) return { kind: 'other', reference: null };
  switch (error.code) {
    case SESSIONS_ERROR_CODES.weeklyLimit:
      return { kind: 'weeklyLimit', resetsAt: metaDate(error.meta, 'resetsAt') };
    case SESSIONS_ERROR_CODES.restricted:
      return { kind: 'restricted', until: metaDate(error.meta, 'until') };
    case SESSIONS_ERROR_CODES.tooEarly:
      return { kind: 'tooEarly' };
    case SESSIONS_ERROR_CODES.alreadyDisputed:
      return { kind: 'alreadyDisputed' };
    default:
      return { kind: 'other', reference: error.requestId ?? null };
  }
}
