import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import type { ApiCollection, CollectionsApi } from './collections-contract';
import { postSchema } from './http-feed-api';

/** Collection routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const COLLECTION_ENDPOINTS = {
  mine: '/feed/collections',
  person: (id: string) => `/feed/people/${encodeURIComponent(id)}/collections`,
  one: (id: string) => `/feed/collections/${encodeURIComponent(id)}`,
  reports: '/feed/reports',
} as const;

const coverSchema = z.object({
  kind: z.enum(['photo', 'video']),
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
});

export const collectionSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  title: z.string(),
  isMine: z.boolean(),
  postCount: z.number().int().nonnegative(),
  postIds: z.array(z.string()),
  cover: coverSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<ApiCollection>;

const listSchema = z.object({ items: z.array(collectionSchema) });

const pageSchema = z.object({
  collection: collectionSchema,
  items: z.array(postSchema),
  nextCursor: z.string().nullable(),
});

export function createHttpCollectionsApi(baseUrl: string): CollectionsApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ): Promise<T> =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    mine: () => call(COLLECTION_ENDPOINTS.mine, listSchema),
    personCollections: (personId) => call(COLLECTION_ENDPOINTS.person(personId), listSchema),
    collection: (id, cursor) =>
      call(
        `${COLLECTION_ENDPOINTS.one(id)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
        pageSchema,
      ),
    create: (input) =>
      call(COLLECTION_ENDPOINTS.mine, collectionSchema, { method: 'POST', body: input }),
    update: (id, changes) =>
      call(COLLECTION_ENDPOINTS.one(id), collectionSchema, { method: 'PATCH', body: changes }),
    remove: async (id) => {
      await call(COLLECTION_ENDPOINTS.one(id), null, { method: 'DELETE' });
    },
    report: async (id, { reason, note }) => {
      await call(COLLECTION_ENDPOINTS.reports, null, {
        method: 'POST',
        body: { type: 'collection', id, reason, ...(note ? { note } : {}) },
      });
    },
  };
}
