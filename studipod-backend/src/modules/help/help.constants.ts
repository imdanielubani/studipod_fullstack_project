/**
 * Icons a Help topic may use: names the webapp's icon set knows (`ShellIconName`).
 */
export const HELP_ICONS = [
  'user',
  'users',
  'calendar',
  'video',
  'search-user',
  'card',
  'settings',
  'message',
  'search',
  'book',
  'help',
  'shield',
  'bell',
  'groups',
  'file',
  'globe',
  'lock',
  'sparkle',
  'feed',
  'info',
] as const;
export type HelpIcon = (typeof HELP_ICONS)[number];

export const HELP_RULES = {
  keyMax: 60,
  slugMax: 80,
  topicTitleMax: 80,
  topicDescriptionMax: 200,
  articleTitleMax: 120,
  summaryMax: 200,
  /** The Markdown body, in UTF-8 bytes. */
  bodyMaxBytes: 100 * 1024,
  relatedMax: 3,
  /** Topics and articles per topic (each list is reordered as a whole). */
  maxTopics: 50,
  maxArticlesPerTopic: 200,
  searchMinLength: 2,
  searchMaxLength: 100,
  searchDefaultLimit: 10,
  searchMaxLimit: 20,
  pageSize: 10,
  maxPageSize: 50,
  maxPage: 1000,
  /** Reading speed for "N min read". */
  wordsPerMinute: 200,
  /** Public reads: browsers and proxies may keep a copy this long. */
  cacheSeconds: 60,
  staleSeconds: 300,
  /** "Was this helpful?": a comment kept with a "no". */
  feedbackCommentMax: 500,
  feedbackPageSize: 10,
} as const;

/** Lowercase words joined by single hyphens: "getting-started", "cancel-reschedule". */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
} as const;

/** Audit log event names. */
export const HELP_AUDIT = {
  topicCreated: 'admin.help.topic_created',
  topicUpdated: 'admin.help.topic_updated',
  topicDeleted: 'admin.help.topic_deleted',
  topicsReordered: 'admin.help.topics_reordered',
  articleCreated: 'admin.help.article_created',
  articleUpdated: 'admin.help.article_updated',
  articleDeleted: 'admin.help.article_deleted',
  articlesReordered: 'admin.help.articles_reordered',
  draftSaved: 'admin.help.draft_saved',
  published: 'admin.help.published',
  unpublished: 'admin.help.unpublished',
  restored: 'admin.help.restored',
} as const;
