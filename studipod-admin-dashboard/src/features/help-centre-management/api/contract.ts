import { z } from 'zod';

export const HELP_ENDPOINTS = {
  overview: '/admin/help',
  topics: '/admin/help/topics',
  topicOrder: '/admin/help/topics/order',
  topic: (id: string) => `/admin/help/topics/${encodeURIComponent(id)}`,
  articleOrder: (topicId: string) =>
    `/admin/help/topics/${encodeURIComponent(topicId)}/articles/order`,
  articles: '/admin/help/articles',
  article: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}`,
  draft: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}/draft`,
  publish: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}/publish`,
  unpublish: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}/unpublish`,
  versions: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}/versions`,
  version: (id: string, version: number) =>
    `/admin/help/articles/${encodeURIComponent(id)}/versions/${version}`,
  restore: (id: string, version: number) =>
    `/admin/help/articles/${encodeURIComponent(id)}/versions/${version}/restore`,
  feedback: (id: string) => `/admin/help/articles/${encodeURIComponent(id)}/feedback`,
} as const;

export const HELP_ERROR_CODES = {
  tooLarge: 'help.too_large',
  draftChanged: 'help.draft_changed',
  nothingToPublish: 'help.nothing_to_publish',
  notPublished: 'help.not_published',
  slugTaken: 'help.slug_taken',
  keyTaken: 'help.key_taken',
  topicNotEmpty: 'help.topic_not_empty',
  orderMismatch: 'help.order_mismatch',
  unknownRelated: 'help.unknown_related',
  tooMany: 'help.too_many',
  incomplete: 'help.incomplete',
  notFound: 'NOT_FOUND',
} as const;

/** Limits the backend enforces too. */
export const HELP_LIMITS = {
  topicTitleMax: 80,
  topicDescriptionMax: 200,
  articleTitleMax: 120,
  summaryMax: 200,
  relatedMax: 3,
  pageSize: 10,
  /** Articles shown per page under a topic. */
  articlesPerPage: 8,
  /** "Was this helpful?" comments shown at once. */
  feedbackPageSize: 10,
} as const;

/** Topic icons, named as the webapp names them, with how they read here. */
export const HELP_ICON_LABELS: Readonly<Record<string, string>> = {
  user: 'Person',
  users: 'People',
  calendar: 'Calendar',
  video: 'Video',
  'search-user': 'Find a person',
  card: 'Card',
  settings: 'Settings',
  message: 'Message',
  search: 'Search',
  book: 'Book',
  help: 'Question',
  shield: 'Shield',
  bell: 'Bell',
  groups: 'Groups',
  file: 'File',
  globe: 'Globe',
  lock: 'Lock',
  sparkle: 'Sparkle',
  feed: 'Feed',
  info: 'Information',
};

const iso = z.string();
export const articleStatusSchema = z.enum(['draft', 'published', 'changes']);
export type HelpArticleStatus = z.infer<typeof articleStatusSchema>;

export const helpArticleSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  topicId: z.string(),
  position: z.number().int(),
  isListed: z.boolean(),
  title: z.string(),
  status: articleStatusSchema,
  publishedVersion: z.number().int().nullable(),
  publishedAt: iso.nullable(),
  publishedBy: z.string().nullable(),
  draftUpdatedAt: iso,
  draftUpdatedBy: z.string().nullable(),
});
export type HelpArticleSummary = z.infer<typeof helpArticleSummarySchema>;

export const helpTopicSchema = z.object({
  id: z.string(),
  key: z.string(),
  title: z.string(),
  description: z.string(),
  icon: z.string(),
  position: z.number().int(),
  visible: z.boolean(),
  articleCount: z.number().int(),
  publishedCount: z.number().int(),
});
export type HelpTopic = z.infer<typeof helpTopicSchema>;

/** What candidates answered to "Was this helpful?". */
export const helpFeedbackStatsSchema = z.object({
  helpful: z.number().int(),
  notHelpful: z.number().int(),
  total: z.number().int(),
  /** Whole percent of "yes"; null with no answers yet. */
  helpfulPercent: z.number().int().nullable(),
});
export type HelpFeedbackStats = z.infer<typeof helpFeedbackStatsSchema>;

export const helpArticleListItemSchema = helpArticleSummarySchema.extend({
  feedback: helpFeedbackStatsSchema,
});
export type HelpArticleListItem = z.infer<typeof helpArticleListItemSchema>;

export const helpTopicWithArticlesSchema = helpTopicSchema.extend({
  articles: z.array(helpArticleListItemSchema),
});
export type HelpTopicWithArticles = z.infer<typeof helpTopicWithArticlesSchema>;

export const helpOverviewSchema = z.object({
  topics: z.array(helpTopicWithArticlesSchema),
  icons: z.array(z.string()),
});
export type HelpOverview = z.infer<typeof helpOverviewSchema>;

export const helpArticleDetailSchema = helpArticleSummarySchema.extend({
  topic: z.object({ id: z.string(), key: z.string(), title: z.string() }),
  related: z.array(z.string()),
  draft: z.object({
    title: z.string(),
    summary: z.string(),
    body: z.string(),
    revision: z.number().int(),
    restoredFrom: z.number().int().nullable(),
  }),
  published: z
    .object({
      version: z.number().int(),
      title: z.string(),
      summary: z.string(),
      body: z.string(),
      publishedAt: iso,
      publishedBy: z.string().nullable(),
    })
    .nullable(),
  maxBodyBytes: z.number().int(),
});
export type HelpArticleDetail = z.infer<typeof helpArticleDetailSchema>;

export const helpVersionSchema = z.object({
  version: z.number().int(),
  title: z.string(),
  publishedAt: iso,
  publishedBy: z.string().nullable(),
  isCurrent: z.boolean(),
});
export type HelpVersion = z.infer<typeof helpVersionSchema>;

export const helpVersionDetailSchema = helpVersionSchema.extend({
  summary: z.string(),
  body: z.string(),
});
export type HelpVersionDetail = z.infer<typeof helpVersionDetailSchema>;

export const helpVersionPageSchema = z.object({
  items: z.array(helpVersionSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type HelpVersionPage = z.infer<typeof helpVersionPageSchema>;

export const helpFeedbackSchema = helpFeedbackStatsSchema.extend({
  comments: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        comment: z.string(),
        author: z.string(),
        answeredAt: iso,
      }),
    ),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  }),
});
export type HelpFeedback = z.infer<typeof helpFeedbackSchema>;

export type TopicInput = { title: string; description: string; icon: string };
export type TopicChanges = Partial<TopicInput> & { visible?: boolean };
export type ArticleInput = { topicId: string; title: string; summary: string };
export type ArticleChanges = {
  topicId?: string;
  slug?: string;
  isListed?: boolean;
  related?: string[];
};
export type DraftInput = { title: string; summary: string; body: string; revision: number };

export interface HelpApi {
  overview(): Promise<HelpOverview>;
  createTopic(input: TopicInput): Promise<HelpTopic>;
  updateTopic(id: string, changes: TopicChanges): Promise<HelpTopic>;
  deleteTopic(id: string): Promise<void>;
  reorderTopics(ids: string[]): Promise<HelpOverview>;
  reorderArticles(topicId: string, ids: string[]): Promise<HelpArticleSummary[]>;
  createArticle(input: ArticleInput): Promise<HelpArticleDetail>;
  getArticle(id: string): Promise<HelpArticleDetail>;
  updateArticle(id: string, changes: ArticleChanges): Promise<HelpArticleDetail>;
  deleteArticle(id: string): Promise<void>;
  saveDraft(id: string, input: DraftInput): Promise<HelpArticleDetail>;
  publish(id: string, revision: number): Promise<HelpArticleDetail>;
  unpublish(id: string): Promise<HelpArticleDetail>;
  versions(id: string, page: number): Promise<HelpVersionPage>;
  version(id: string, version: number): Promise<HelpVersionDetail>;
  restore(id: string, version: number, revision: number): Promise<HelpArticleDetail>;
  feedback(id: string, page: number): Promise<HelpFeedback>;
}
