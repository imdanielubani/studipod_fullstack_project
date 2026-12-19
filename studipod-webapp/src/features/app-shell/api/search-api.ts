import { z } from 'zod';

import { getApiBaseUrl } from '@/config/env';
import { withAccessToken } from '@/features/authentication/api/session-request';
import { sessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';

/** What the server searches, in its section order (`GET /v1/search`). */
export const REMOTE_SEARCH_TYPES = [
  'people',
  'posts',
  'exams',
  'groups',
  'sessions',
  'chats',
] as const;
export type RemoteSearchType = (typeof REMOTE_SEARCH_TYPES)[number];

export const SEARCH_ENDPOINT = '/search';
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_UNAVAILABLE = 'SEARCH_UNAVAILABLE';

const RELATIONS = ['none', 'requested', 'received', 'connected'] as const;

const itemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  subtitle: z.string().nullable().catch(null),
  initials: z.string().nullable().catch(null),
  photoUrl: z.string().nullable().catch(null),
  relation: z.enum(RELATIONS).optional().catch(undefined),
  isMine: z.boolean().optional().catch(undefined),
  memberCount: z.number().optional().catch(undefined),
  startsAt: z.string().optional().catch(undefined),
  status: z.string().optional().catch(undefined),
  kind: z.enum(['direct', 'group', 'post', 'reel']).optional().catch(undefined),
  thumbnailUrl: z.string().nullable().optional().catch(null),
  createdAt: z.string().optional().catch(undefined),
  authorId: z.string().optional().catch(undefined),
});

const sectionSchema = z.object({
  type: z.string(),
  items: z.array(itemSchema),
  nextCursor: z.string().nullable().catch(null),
});

const searchSchema = z.object({
  query: z.string(),
  sections: z.array(sectionSchema),
});

export type RemoteSearchItem = z.infer<typeof itemSchema>;
export type RemoteSearchSection = {
  type: RemoteSearchType;
  items: readonly RemoteSearchItem[];
  nextCursor: string | null;
};
export type RemoteSearch = { query: string; sections: readonly RemoteSearchSection[] };

export type SearchRequest = {
  q: string;
  types?: readonly RemoteSearchType[];
  limit?: number;
  cursor?: string;
};

export type SearchApi = {
  search: (request: SearchRequest, signal?: AbortSignal) => Promise<RemoteSearch>;
};

const isRemoteType = (type: string): type is RemoteSearchType =>
  (REMOTE_SEARCH_TYPES as readonly string[]).includes(type);

/** `?q=…&types=…&limit=…&cursor=…` */
export function searchPath(request: SearchRequest): string {
  const params = new URLSearchParams({ q: request.q });
  if (request.types && request.types.length > 0) params.set('types', request.types.join(','));
  if (request.limit !== undefined) params.set('limit', String(request.limit));
  if (request.cursor !== undefined) params.set('cursor', request.cursor);
  return `${SEARCH_ENDPOINT}?${params.toString()}`;
}

export function createHttpSearchApi(baseUrl: string): SearchApi {
  return {
    search: async (request, signal) => {
      const answer = await withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, searchPath(request), { schema: searchSchema, accessToken, signal }),
      );
      // A section an older webapp doesn't know is left out rather than failing the search.
      return {
        query: answer.query,
        sections: answer.sections.flatMap((section) =>
          isRemoteType(section.type) ? [{ ...section, type: section.type }] : [],
        ),
      };
    },
  };
}

function createUnavailableSearchApi(): SearchApi {
  return {
    search: () =>
      Promise.reject(
        new ApiError({
          status: 503,
          code: SEARCH_UNAVAILABLE,
          message: 'Search is not available yet.',
        }),
      ),
  };
}

/**
 * Search asks the server only with a real API (`http`, or `unavailable` in a production
 * build without one); development and tests without an API (and the mock) search the
 * built-in examples on the device.
 */
export function isSearchLive(): boolean {
  const source = sessionsSource();
  return source === 'http' || source === 'unavailable';
}

let searchApi: SearchApi | null = null;

/** The search API for this environment (created once per page load). */
export function loadSearchApi(): SearchApi {
  if (searchApi) return searchApi;
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  searchApi = baseUrl ? createHttpSearchApi(baseUrl) : createUnavailableSearchApi();
  return searchApi;
}
