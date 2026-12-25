/** The Help centre candidates read: topics, published articles and search. */

/** An article as listed under its topic. */
export type HelpArticleSummary = {
  slug: string;
  title: string;
  summary: string;
  /** Shown under its topic on the Help page; the rest are found by search and links. */
  isListed: boolean;
};

/** A topic with its published articles, in order. */
export type HelpTopic = {
  key: string;
  title: string;
  description: string;
  /** One of the shell icon names; unknown names show a book. */
  icon: string;
  articles: HelpArticleSummary[];
};

export type HelpTopicRef = { key: string; title: string; icon: string };

/** A published article with its Markdown text. */
export type HelpArticle = {
  slug: string;
  title: string;
  summary: string;
  /** Markdown, rendered without raw HTML. */
  body: string;
  topic: HelpTopicRef;
  /** ISO instant, shown as "Updated". */
  publishedAt: string;
  readMinutes: number;
  related: { slug: string; title: string }[];
};

export type HelpSearchHit = {
  slug: string;
  title: string;
  summary: string;
  topic: HelpTopicRef;
};

export type HelpSearchResult = { query: string; items: HelpSearchHit[]; total: number };

/** The candidate's answer to "Was this helpful?"; all null before they answer. */
export type HelpFeedback = {
  helpful: boolean | null;
  comment: string | null;
  answeredAt: string | null;
};

export type HelpFeedbackInput = { helpful: boolean; comment?: string | null };

export type HelpApi = {
  topics(): Promise<HelpTopic[]>;
  article(slug: string): Promise<HelpArticle>;
  search(query: string): Promise<HelpSearchResult>;
  /** Needs a signed-in candidate. */
  feedback(slug: string): Promise<HelpFeedback>;
  /** Saves "Yes" or "No", replacing an earlier answer. Needs a signed-in candidate. */
  sendFeedback(slug: string, input: HelpFeedbackInput): Promise<HelpFeedback>;
};

export const HELP_LIMITS = {
  /** Shorter queries aren't sent. */
  searchMin: 2,
  searchMax: 100,
  /** Results asked for at once. */
  searchLimit: 20,
  /** A comment kept with a "No". */
  feedbackCommentMax: 500,
} as const;

export const HELP_ERROR_CODES = {
  unavailable: 'HELP_UNAVAILABLE',
  notFound: 'NOT_FOUND',
} as const;
