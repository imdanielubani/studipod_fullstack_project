import { matchRank, searchWords } from '../../gateway/search/search-match';
import { normalise } from '../../shared/helpers/search-text';
import { fullName, type NamedAdmin } from '../legal/legal-views';
import { HELP_ICONS, HELP_RULES as RULES, SLUG_PATTERN, type HelpIcon } from './help.constants';

// The shapes the Help centre answers with, and the small rules they share.

export { bodyBytes, etagOf, matchesEtag, normaliseBody } from '../legal/legal-views';

// ---------------------------------------------------------------------------------------
// What candidates read
// ---------------------------------------------------------------------------------------

export interface PublicArticleSummaryView {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  /** Shown under its topic on the Help page; the rest are found by search and links. */
  readonly isListed: boolean;
}

export interface PublicTopicView {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly articles: PublicArticleSummaryView[];
}

export interface PublicTopicRef {
  readonly key: string;
  readonly title: string;
  readonly icon: string;
}

export interface PublicArticleView {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  /** Markdown. Render it without raw HTML. */
  readonly body: string;
  readonly topic: PublicTopicRef;
  readonly publishedAt: string;
  readonly readMinutes: number;
  readonly related: { readonly slug: string; readonly title: string }[];
}

export interface HelpSearchHitView {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly topic: PublicTopicRef;
}

export interface HelpSearchView {
  readonly query: string;
  readonly items: HelpSearchHitView[];
  readonly total: number;
}

// ---------------------------------------------------------------------------------------
// Support › Help centre
// ---------------------------------------------------------------------------------------

/**
 * "draft": candidates can't read it (never published, or unpublished).
 * "published": candidates read the draft as it is. "changes": published, with draft changes.
 */
export type HelpArticleStatus = 'draft' | 'published' | 'changes';

export interface AdminTopicView {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly position: number;
  readonly visible: boolean;
  readonly articleCount: number;
  readonly publishedCount: number;
}

export interface AdminArticleSummaryView {
  readonly id: string;
  readonly slug: string;
  readonly topicId: string;
  readonly position: number;
  readonly isListed: boolean;
  /** The draft's title. */
  readonly title: string;
  readonly status: HelpArticleStatus;
  readonly publishedVersion: number | null;
  readonly publishedAt: string | null;
  readonly publishedBy: string | null;
  readonly draftUpdatedAt: string;
  /** Full name of who last changed the draft; null for the starting text. */
  readonly draftUpdatedBy: string | null;
}

/** "Was this helpful?" answers for an article. */
export interface HelpFeedbackStatsView {
  readonly helpful: number;
  readonly notHelpful: number;
  readonly total: number;
  /** Whole percent of "yes" answers; null with no answers yet. */
  readonly helpfulPercent: number | null;
}

/** An article in the Help centre list, with what candidates answered. */
export interface AdminArticleListItemView extends AdminArticleSummaryView {
  readonly feedback: HelpFeedbackStatsView;
}

export interface AdminTopicWithArticlesView extends AdminTopicView {
  readonly articles: AdminArticleListItemView[];
}

export interface AdminHelpOverviewView {
  readonly topics: AdminTopicWithArticlesView[];
  readonly icons: readonly string[];
}

export interface AdminArticleDetailView extends AdminArticleSummaryView {
  readonly topic: { readonly id: string; readonly key: string; readonly title: string };
  readonly related: string[];
  readonly draft: {
    readonly title: string;
    readonly summary: string;
    readonly body: string;
    /** Send it back when saving or publishing, so nobody's changes are lost. */
    readonly revision: number;
    readonly restoredFrom: number | null;
  };
  readonly published: {
    readonly version: number;
    readonly title: string;
    readonly summary: string;
    readonly body: string;
    readonly publishedAt: string;
    readonly publishedBy: string | null;
  } | null;
  readonly maxBodyBytes: number;
}

export interface HelpVersionView {
  readonly version: number;
  readonly title: string;
  readonly publishedAt: string;
  readonly publishedBy: string | null;
  /** What candidates read now. */
  readonly isCurrent: boolean;
}

export interface HelpVersionDetailView extends HelpVersionView {
  readonly summary: string;
  readonly body: string;
}

export interface HelpVersionPage {
  readonly items: HelpVersionView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

// ---------------------------------------------------------------------------------------
// Rows and rules
// ---------------------------------------------------------------------------------------

export interface TopicRow {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly position: number;
  readonly visible: boolean;
}

export interface ArticleRow {
  readonly id: string;
  readonly slug: string;
  readonly topicId: string;
  readonly position: number;
  readonly isListed: boolean;
  readonly relatedSlugs: readonly string[];
  readonly draftTitle: string;
  readonly draftSummary: string;
  readonly draftBody: string;
  readonly draftRevision: number;
  readonly draftUpdatedAt: Date;
  readonly draftRestoredFrom: number | null;
  readonly draftUpdatedBy: NamedAdmin | null;
  readonly publishedVersion: number | null;
  readonly publishedTitle: string | null;
  readonly publishedSummary: string | null;
  readonly publishedBody: string | null;
  readonly publishedAt: Date | null;
  readonly publishedBy: NamedAdmin | null;
}

export interface VersionRow {
  readonly version: number;
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly publishedAt: Date;
  readonly publishedBy: NamedAdmin | null;
}

export const isHelpIcon = (value: string): value is HelpIcon =>
  (HELP_ICONS as readonly string[]).includes(value);

export function articleStatus(row: ArticleRow): HelpArticleStatus {
  if (row.publishedVersion === null) return 'draft';
  const same =
    row.publishedTitle === row.draftTitle &&
    row.publishedSummary === row.draftSummary &&
    row.publishedBody === row.draftBody;
  return same ? 'published' : 'changes';
}

/** "Cancel or reschedule?" → "cancel-or-reschedule" (accents dropped, at most 80 letters). */
export function slugify(text: string, max: number = RULES.slugMax): string {
  const slug = normalise(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
  return SLUG_PATTERN.test(slug) ? slug : 'article';
}

/** The first of `base`, `base-2`, `base-3`… that isn't taken. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>, max: number): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, max - suffix.length).replace(/-+$/g, '')}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** "N min read": words in the Markdown at 200 a minute, at least 1. */
export function readMinutes(body: string): number {
  const words = body
    .replace(/[#*_`>[\]()-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / RULES.wordsPerMinute));
}

export function topicView(
  row: TopicRow,
  articles: readonly Pick<ArticleRow, 'publishedVersion'>[],
): AdminTopicView {
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    description: row.description,
    icon: row.icon,
    position: row.position,
    visible: row.visible,
    articleCount: articles.length,
    publishedCount: articles.filter((article) => article.publishedVersion !== null).length,
  };
}

export function articleSummary(row: ArticleRow): AdminArticleSummaryView {
  return {
    id: row.id,
    slug: row.slug,
    topicId: row.topicId,
    position: row.position,
    isListed: row.isListed,
    title: row.draftTitle,
    status: articleStatus(row),
    publishedVersion: row.publishedVersion,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    publishedBy: fullName(row.publishedBy),
    draftUpdatedAt: row.draftUpdatedAt.toISOString(),
    draftUpdatedBy: fullName(row.draftUpdatedBy),
  };
}

export function articleDetail(row: ArticleRow, topic: TopicRow): AdminArticleDetailView {
  const isPublished =
    row.publishedVersion !== null &&
    row.publishedTitle !== null &&
    row.publishedSummary !== null &&
    row.publishedBody !== null &&
    row.publishedAt !== null;
  return {
    ...articleSummary(row),
    topic: { id: topic.id, key: topic.key, title: topic.title },
    related: [...row.relatedSlugs],
    draft: {
      title: row.draftTitle,
      summary: row.draftSummary,
      body: row.draftBody,
      revision: row.draftRevision,
      restoredFrom: row.draftRestoredFrom,
    },
    published: isPublished
      ? {
          version: row.publishedVersion,
          title: row.publishedTitle,
          summary: row.publishedSummary,
          body: row.publishedBody,
          publishedAt: row.publishedAt.toISOString(),
          publishedBy: fullName(row.publishedBy),
        }
      : null,
    maxBodyBytes: RULES.bodyMaxBytes,
  };
}

export function versionView(row: VersionRow, current: number | null): HelpVersionView {
  return {
    version: row.version,
    title: row.title,
    publishedAt: row.publishedAt.toISOString(),
    publishedBy: fullName(row.publishedBy),
    isCurrent: row.version === current,
  };
}

export function versionDetailView(row: VersionRow, current: number | null): HelpVersionDetailView {
  return { ...versionView(row, current), summary: row.summary, body: row.body };
}

// ---------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------

export interface SearchableArticle {
  readonly title: string;
  readonly summary: string;
  readonly body: string;
}

/** Titles rank first (as Search ranks names), then summaries, then the text. */
const SUMMARY_RANK = 4;
const BODY_RANK = 5;

/**
 * How well an article matches, lower is better, or null when a word is missing. Every word
 * must appear somewhere in the article; any case, accents ignored.
 */
export function articleRank(article: SearchableArticle, query: string): number | null {
  const words = searchWords(query);
  if (words.length === 0) return null;
  const everything = normalise(`${article.title} ${article.summary} ${article.body}`);
  if (!words.every((word) => everything.includes(word))) return null;
  const title = matchRank(article.title, query);
  if (title !== null) return title;
  if (matchRank(article.summary, query) !== null) return SUMMARY_RANK;
  return BODY_RANK;
}

/** The matching articles, best first, then in the order given (stable). */
export function rankArticles<T extends SearchableArticle>(
  articles: readonly T[],
  query: string,
): T[] {
  return articles
    .map((article, index) => ({ article, index, rank: articleRank(article, query) }))
    .filter((entry): entry is { article: T; index: number; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.article);
}
