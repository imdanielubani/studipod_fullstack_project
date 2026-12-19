import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  FEED_ENDPOINTS as E,
  accessPageSchema,
  activityPageSchema,
  commentItemSchema,
  collectionItemSchema,
  collectionPageSchema,
  commentPageSchema,
  contentItemSchema,
  contentPageSchema,
  feedChallengeSchema,
  feedChangeResponseSchema,
  feedChangeResultSchema,
  feedFiltersSchema,
  feedSummarySchema,
  photoItemSchema,
  photoPageSchema,
  storyItemSchema,
  storyPageSchema,
  type FeedApi,
} from './contract';

/** FeedApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpFeedApi(http: HttpClient): FeedApi {
  const get = <T extends z.ZodType>(path: string, schema: T) =>
    http.request(path, { method: 'GET', authenticated: true, schema });
  const post = <T extends z.ZodType>(path: string, schema: T, body: unknown) =>
    http.request(path, { method: 'POST', authenticated: true, body, schema });

  return {
    getSummary: () => get(E.summary, feedSummarySchema),
    getFilters: () => get(E.filters, feedFiltersSchema),
    listContent: (query) => get(E.content(query), contentPageSchema),
    getContent: (id, kind) => get(E.contentItem(id, kind), contentItemSchema),
    listComments: (query) => get(E.comments(query), commentPageSchema),
    getComment: (id) => get(E.comment(id), commentItemSchema),
    listPhotos: (query) => get(E.photos(query), photoPageSchema),
    getPhoto: (id) => get(E.photo(id), photoItemSchema),
    listCollections: (query) => get(E.collections(query), collectionPageSchema),
    getCollection: (id) => get(E.collection(id), collectionItemSchema),
    listStories: (query) => get(E.stories(query), storyPageSchema),
    getStory: (id) => get(E.story(id), storyItemSchema),
    listAccess: (query) => get(E.access(query), accessPageSchema),
    listActivity: (query) => get(E.activity(query), activityPageSchema),
    change: (change) => {
      const { path, body } = E.change(change);
      return post(path, feedChangeResponseSchema, body);
    },
    confirm: (challengeId, code) => post(E.confirm(challengeId), feedChangeResultSchema, { code }),
    resend: (challengeId) => post(E.resend(challengeId), feedChallengeSchema, {}),
  };
}
