import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { HELP_RULES as RULES } from './help.constants';
import { articleNotFound } from './help.errors';
import {
  etagOf,
  rankArticles,
  readMinutes,
  type HelpSearchView,
  type PublicArticleView,
  type PublicTopicView,
} from './help-views';

/** Published articles whose topic is visible: all candidates ever see. */
const LIVE = {
  publishedVersion: { not: null },
  topic: { visible: true },
} satisfies Prisma.HelpArticleWhereInput;

const TOPIC_REF = { select: { key: true, title: true, icon: true } } as const;

/** A weak validator for any public answer: changes whenever what it shows changes. */
const etagFor = (kind: string, value: unknown): string => etagOf([kind, JSON.stringify(value)]);

/**
 * What candidates read in Help & support: visible topics with their published articles, an
 * article, and search. Drafts never appear here.
 */
@Injectable()
export class HelpService {
  constructor(private readonly prisma: PrismaService) {}

  async topics(): Promise<{ items: PublicTopicView[]; etag: string }> {
    const topics = await this.prisma.helpTopic.findMany({
      where: { visible: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: {
        key: true,
        title: true,
        description: true,
        icon: true,
        articles: {
          where: { publishedVersion: { not: null } },
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          select: { slug: true, publishedTitle: true, publishedSummary: true, isListed: true },
        },
      },
    });
    const items = topics
      .filter((topic) => topic.articles.length > 0)
      .map((topic) => ({
        key: topic.key,
        title: topic.title,
        description: topic.description,
        icon: topic.icon,
        articles: topic.articles.map((article) => ({
          slug: article.slug,
          title: article.publishedTitle ?? '',
          summary: article.publishedSummary ?? '',
          isListed: article.isListed,
        })),
      }));
    return { items, etag: etagFor('topics', items) };
  }

  async article(slug: string): Promise<{ article: PublicArticleView; etag: string }> {
    const row = await this.prisma.helpArticle.findFirst({
      where: { slug, ...LIVE },
      select: {
        slug: true,
        relatedSlugs: true,
        publishedTitle: true,
        publishedSummary: true,
        publishedBody: true,
        publishedAt: true,
        topic: TOPIC_REF,
      },
    });
    if (!row?.publishedAt) throw articleNotFound();
    const relatedSlugs = row.relatedSlugs.filter((related) => related !== row.slug);
    const relatedRows = relatedSlugs.length
      ? await this.prisma.helpArticle.findMany({
          where: { slug: { in: relatedSlugs }, ...LIVE },
          select: { slug: true, publishedTitle: true },
        })
      : [];
    const titles = new Map(relatedRows.map((r) => [r.slug, r.publishedTitle ?? '']));
    const body = row.publishedBody ?? '';
    const article: PublicArticleView = {
      slug: row.slug,
      title: row.publishedTitle ?? '',
      summary: row.publishedSummary ?? '',
      body,
      topic: row.topic,
      publishedAt: row.publishedAt.toISOString(),
      readMinutes: readMinutes(body),
      related: relatedSlugs
        .filter((related) => titles.has(related))
        .map((related) => ({ slug: related, title: titles.get(related)! })),
    };
    return { article, etag: etagFor('article', article) };
  }

  /**
   * Published articles matching every word typed, best first: titles, then summaries, then
   * the text. Articles are few, so they are ranked in memory.
   */
  async search(query: string, limit: number): Promise<{ result: HelpSearchView; etag: string }> {
    const rows = await this.prisma.helpArticle.findMany({
      where: LIVE,
      orderBy: [{ topic: { position: 'asc' } }, { position: 'asc' }],
      select: {
        slug: true,
        publishedTitle: true,
        publishedSummary: true,
        publishedBody: true,
        topic: TOPIC_REF,
      },
    });
    const ranked = rankArticles(
      rows.map((row) => ({
        slug: row.slug,
        title: row.publishedTitle ?? '',
        summary: row.publishedSummary ?? '',
        body: row.publishedBody ?? '',
        topic: row.topic,
      })),
      query,
    );
    const capped = Math.min(Math.max(limit, 1), RULES.searchMaxLimit);
    const result: HelpSearchView = {
      query,
      items: ranked.slice(0, capped).map(({ slug, title, summary, topic }) => ({
        slug,
        title,
        summary,
        topic,
      })),
      total: ranked.length,
    };
    return { result, etag: etagFor('search', result) };
  }
}
