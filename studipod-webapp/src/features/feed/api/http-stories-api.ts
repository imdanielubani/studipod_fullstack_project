import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { API_RELATIONSHIPS, type ApiPerson } from './contract';
import type {
  ApiPersonStories,
  ApiStory,
  ApiStoryTray,
  ApiStoryViewers,
  StoriesApi,
} from './stories-contract';

/** Story routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const STORY_ENDPOINTS = {
  tray: '/feed/stories',
  person: (id: string) => `/feed/people/${encodeURIComponent(id)}/stories`,
  one: (id: string) => `/feed/stories/${encodeURIComponent(id)}`,
  view: (id: string) => `/feed/stories/${encodeURIComponent(id)}/view`,
  viewers: (id: string) => `/feed/stories/${encodeURIComponent(id)}/viewers`,
  reports: '/feed/reports',
} as const;

const personSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
  profession: z.string(),
  exam: z.string(),
  relationship: z.enum(API_RELATIONSHIPS),
}) satisfies z.ZodType<ApiPerson>;

export const storySchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  kind: z.enum(['photo', 'video']),
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  durationSeconds: z.number().int().nullable(),
  text: z.string(),
  postedAt: z.string(),
  expiresAt: z.string(),
  isSeen: z.boolean(),
  isMine: z.boolean(),
  viewerCount: z.number().int().nonnegative().nullable(),
}) satisfies z.ZodType<ApiStory>;

const trayEntrySchema = z.object({
  person: personSchema,
  storyCount: z.number().int().nonnegative(),
  hasUnseen: z.boolean(),
  latestAt: z.string().nullable(),
});

const traySchema = z.object({
  mine: trayEntrySchema,
  people: z.array(trayEntrySchema),
}) satisfies z.ZodType<ApiStoryTray>;

const personStoriesSchema = z.object({
  person: personSchema,
  stories: z.array(storySchema),
}) satisfies z.ZodType<ApiPersonStories>;

const viewersSchema = z.object({
  items: z.array(z.object({ person: personSchema, viewedAt: z.string() })),
  total: z.number().int().nonnegative(),
  nextCursor: z.string().nullable(),
}) satisfies z.ZodType<ApiStoryViewers>;

export function createHttpStoriesApi(baseUrl: string): StoriesApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown } = {},
  ): Promise<T> =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    tray: () => call(STORY_ENDPOINTS.tray, traySchema),
    personStories: (personId) => call(STORY_ENDPOINTS.person(personId), personStoriesSchema),
    create: (input) =>
      call(STORY_ENDPOINTS.tray, storySchema, {
        method: 'POST',
        body: { uploadId: input.uploadId, ...(input.text ? { text: input.text } : {}) },
      }),
    remove: async (id) => {
      await call(STORY_ENDPOINTS.one(id), null, { method: 'DELETE' });
    },
    markViewed: async (id) => {
      await call(STORY_ENDPOINTS.view(id), null, { method: 'PUT' });
    },
    viewers: (id, cursor) =>
      call(
        `${STORY_ENDPOINTS.viewers(id)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
        viewersSchema,
      ),
    report: async (id, { reason, note }) => {
      await call(STORY_ENDPOINTS.reports, null, {
        method: 'POST',
        body: { type: 'story', id, reason, ...(note ? { note } : {}) },
      });
    },
  };
}
