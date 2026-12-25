import messages from '@/i18n/messages/en-GB/help.json';
import { ApiError } from '@/lib/api/api-error';

import {
  ARTICLE_META,
  articlesIn,
  HELP_ARTICLES,
  HELP_TOPICS,
  searchArticles,
  TOPIC_ICONS,
  type ArticleText,
  type HelpArticleId,
  type HelpTopic as FixedTopic,
} from '@/features/settings/lib/help-articles';

import {
  HELP_ERROR_CODES,
  HELP_LIMITS,
  type HelpApi,
  type HelpArticle,
  type HelpFeedback,
  type HelpTopicRef,
} from './contract';

const LATENCY_MS = 300;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type FixedArticle = ArticleText & { updated: string; minutes: number };
const TEXT = messages.Help.articles as Record<HelpArticleId, FixedArticle>;
const TOPIC_TITLES = messages.Help.topics as Record<FixedTopic, string>;
const textOf = (id: HelpArticleId): ArticleText => TEXT[id];

/** "Nov 2026" becomes the first of that month. */
function publishedAtOf(updated: string): string {
  const parsed = Date.parse(`1 ${updated} 09:00 UTC`);
  return new Date(Number.isNaN(parsed) ? Date.UTC(2026, 10, 1, 9) : parsed).toISOString();
}

const topicRef = (topic: FixedTopic): HelpTopicRef => ({
  key: topic,
  title: TOPIC_TITLES[topic],
  icon: TOPIC_ICONS[topic],
});

function bodyOf(text: ArticleText): string {
  return text.sections.map((section) => `## ${section.title}\n\n${section.body}`).join('\n\n');
}

function articleOf(id: HelpArticleId): HelpArticle {
  const text = TEXT[id];
  const { topic, related } = ARTICLE_META[id];
  return {
    slug: id,
    title: text.title,
    summary: text.summary,
    body: bodyOf(text),
    topic: topicRef(topic),
    publishedAt: publishedAtOf(text.updated),
    readMinutes: text.minutes,
    related: related.map((slug) => ({ slug, title: TEXT[slug].title })),
  };
}

const isFixedArticle = (slug: string): slug is HelpArticleId =>
  (HELP_ARTICLES as readonly string[]).includes(slug);

/**
 * The sample Help centre for development with NEXT_PUBLIC_AUTH_MOCK=true: the fixed
 * articles the webapp shipped with, in the shape the API answers with.
 */
export function createMockHelpApi({
  latencyMs = LATENCY_MS,
}: { latencyMs?: number } = {}): HelpApi {
  // Answers kept for this page load only.
  let answers: Readonly<Record<string, HelpFeedback>> = {};
  const notFound = () =>
    new ApiError({
      status: 404,
      code: HELP_ERROR_CODES.notFound,
      message: 'We couldn’t find this article.',
    });
  return {
    async topics() {
      await wait(latencyMs);
      return HELP_TOPICS.map((topic) => ({
        ...topicRef(topic),
        description: '',
        articles: articlesIn(topic, { listedOnly: false }).map((id) => ({
          slug: id,
          title: TEXT[id].title,
          summary: TEXT[id].summary,
          isListed: ARTICLE_META[id].isListed,
        })),
      }));
    },
    async article(slug) {
      await wait(latencyMs);
      if (!isFixedArticle(slug)) {
        throw new ApiError({
          status: 404,
          code: HELP_ERROR_CODES.notFound,
          message: 'We couldn’t find this article.',
        });
      }
      return articleOf(slug);
    },
    async search(query) {
      await wait(latencyMs);
      const found = searchArticles(query, textOf);
      return {
        query,
        total: found.length,
        items: found.slice(0, HELP_LIMITS.searchLimit).map((id) => ({
          slug: id,
          title: TEXT[id].title,
          summary: TEXT[id].summary,
          topic: topicRef(ARTICLE_META[id].topic),
        })),
      };
    },
    async feedback(slug) {
      await wait(latencyMs);
      if (!isFixedArticle(slug)) throw notFound();
      return answers[slug] ?? { helpful: null, comment: null, answeredAt: null };
    },
    async sendFeedback(slug, input) {
      await wait(latencyMs);
      if (!isFixedArticle(slug)) throw notFound();
      const comment = input.helpful ? null : input.comment?.trim() || null;
      const saved = { helpful: input.helpful, comment, answeredAt: new Date().toISOString() };
      answers = { ...answers, [slug]: saved };
      return saved;
    },
  };
}
