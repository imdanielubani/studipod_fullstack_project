import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  HELP_ENDPOINTS as E,
  HELP_LIMITS,
  helpArticleDetailSchema,
  helpArticleSummarySchema,
  helpFeedbackSchema,
  helpOverviewSchema,
  helpTopicSchema,
  helpVersionDetailSchema,
  helpVersionPageSchema,
  type HelpApi,
} from './contract';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** HelpApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpHelpApi(http: HttpClient): HelpApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: Method = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });
  const send = async (path: string, method: Method, body?: unknown) => {
    await http.request(path, { method, authenticated: true, body });
  };

  return {
    overview: () => call(E.overview, helpOverviewSchema),
    createTopic: (input) => call(E.topics, helpTopicSchema, 'POST', input),
    updateTopic: (id, changes) => call(E.topic(id), helpTopicSchema, 'PATCH', changes),
    deleteTopic: (id) => send(E.topic(id), 'DELETE'),
    reorderTopics: (ids) => call(E.topicOrder, helpOverviewSchema, 'PUT', { ids }),
    reorderArticles: (topicId, ids) =>
      call(E.articleOrder(topicId), helpArticleSummarySchema.array(), 'PUT', { ids }),
    createArticle: (input) => call(E.articles, helpArticleDetailSchema, 'POST', input),
    getArticle: (id) => call(E.article(id), helpArticleDetailSchema),
    updateArticle: (id, changes) => call(E.article(id), helpArticleDetailSchema, 'PATCH', changes),
    deleteArticle: (id) => send(E.article(id), 'DELETE'),
    saveDraft: (id, input) => call(E.draft(id), helpArticleDetailSchema, 'PUT', input),
    publish: (id, revision) => call(E.publish(id), helpArticleDetailSchema, 'POST', { revision }),
    unpublish: (id) => call(E.unpublish(id), helpArticleDetailSchema, 'POST', {}),
    versions: (id, page) =>
      call(
        `${E.versions(id)}?page=${page}&pageSize=${HELP_LIMITS.pageSize}`,
        helpVersionPageSchema,
      ),
    version: (id, version) => call(E.version(id, version), helpVersionDetailSchema),
    restore: (id, version, revision) =>
      call(E.restore(id, version), helpArticleDetailSchema, 'POST', { revision }),
    feedback: (id, page) =>
      call(
        `${E.feedback(id)}?page=${page}&pageSize=${HELP_LIMITS.feedbackPageSize}`,
        helpFeedbackSchema,
      ),
  };
}
