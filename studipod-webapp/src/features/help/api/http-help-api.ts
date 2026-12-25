import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  HELP_LIMITS,
  type HelpApi,
  type HelpArticle,
  type HelpFeedback,
  type HelpSearchResult,
  type HelpTopic,
} from './contract';

/** Help routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. No sign-in needed. */
export const HELP_ENDPOINTS = {
  topics: '/help/topics',
  article: (slug: string) => `/help/articles/${encodeURIComponent(slug)}`,
  feedback: (slug: string) => `/help/articles/${encodeURIComponent(slug)}/feedback`,
  search: (query: string) =>
    `/help/search?${new URLSearchParams({ q: query, limit: String(HELP_LIMITS.searchLimit) }).toString()}`,
} as const;

const topicRefSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  icon: z.string(),
});

export const helpTopicSchema: z.ZodType<HelpTopic> = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  icon: z.string(),
  articles: z.array(
    z.object({
      slug: z.string().min(1),
      title: z.string().min(1),
      summary: z.string(),
      isListed: z.boolean(),
    }),
  ),
});

export const helpArticleSchema: z.ZodType<HelpArticle> = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  body: z.string(),
  topic: topicRefSchema,
  publishedAt: z.iso.datetime({ offset: true }),
  readMinutes: z.number().int().nonnegative(),
  related: z.array(z.object({ slug: z.string().min(1), title: z.string().min(1) })),
});

export const helpSearchSchema: z.ZodType<HelpSearchResult> = z.object({
  query: z.string(),
  items: z.array(
    z.object({
      slug: z.string().min(1),
      title: z.string().min(1),
      summary: z.string(),
      topic: topicRefSchema,
    }),
  ),
  total: z.number().int().nonnegative(),
});

export const helpFeedbackSchema: z.ZodType<HelpFeedback> = z.object({
  helpful: z.boolean().nullable(),
  comment: z.string().nullable(),
  answeredAt: z.iso.datetime({ offset: true }).nullable(),
});

export function createHttpHelpApi(baseUrl: string): HelpApi {
  return {
    topics: () => apiRequest(baseUrl, HELP_ENDPOINTS.topics, { schema: z.array(helpTopicSchema) }),
    article: (slug) =>
      apiRequest(baseUrl, HELP_ENDPOINTS.article(slug), { schema: helpArticleSchema }),
    search: (query) =>
      apiRequest(baseUrl, HELP_ENDPOINTS.search(query), { schema: helpSearchSchema }),
    feedback: (slug) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, HELP_ENDPOINTS.feedback(slug), {
          schema: helpFeedbackSchema,
          accessToken,
        }),
      ),
    sendFeedback: (slug, input) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, HELP_ENDPOINTS.feedback(slug), {
          method: 'POST',
          schema: helpFeedbackSchema,
          body: input,
          accessToken,
        }),
      ),
  };
}
