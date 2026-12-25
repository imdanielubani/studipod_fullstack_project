import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { HELP_SEED_ARTICLES, HELP_SEED_TOPICS } from './help-seed';

/**
 * Adds the topics and articles StudiPod started with, published as version 1, the first
 * time the API starts (when there are no topics yet). After that administrators own the
 * Help centre and nothing here runs again, so deleted articles stay deleted. Idempotent and
 * safe when several replicas start together.
 */
@Injectable()
export class HelpSeedSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(HelpSeedSync.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sync();
  }

  async sync(): Promise<void> {
    if ((await this.prisma.helpTopic.count()) > 0) return;
    const added = await this.prisma.$transaction(async (tx) => {
      await tx.helpTopic.createMany({
        data: HELP_SEED_TOPICS.map((topic, position) => ({ ...topic, position })),
        skipDuplicates: true,
      });
      const topics = await tx.helpTopic.findMany({ select: { id: true, key: true } });
      const topicIds = new Map(topics.map((topic) => [topic.key, topic.id]));
      const positions = new Map<string, number>();
      const now = new Date();
      const { count } = await tx.helpArticle.createMany({
        data: HELP_SEED_ARTICLES.flatMap((article) => {
          const topicId = topicIds.get(article.topic);
          if (!topicId) return [];
          const position = positions.get(topicId) ?? 0;
          positions.set(topicId, position + 1);
          return [
            {
              slug: article.slug,
              topicId,
              position,
              isListed: article.isListed,
              relatedSlugs: [...article.related],
              draftTitle: article.title,
              draftSummary: article.summary,
              draftBody: article.body,
              publishedVersion: 1,
              publishedTitle: article.title,
              publishedSummary: article.summary,
              publishedBody: article.body,
              publishedAt: now,
            },
          ];
        }),
        skipDuplicates: true,
      });
      const articles = await tx.helpArticle.findMany({
        where: { publishedVersion: 1, versions: { none: {} } },
        select: { id: true, publishedTitle: true, publishedSummary: true, publishedBody: true },
      });
      await tx.helpArticleVersion.createMany({
        data: articles.map((article) => ({
          articleId: article.id,
          version: 1,
          title: article.publishedTitle ?? '',
          summary: article.publishedSummary ?? '',
          body: article.publishedBody ?? '',
          publishedAt: now,
        })),
        skipDuplicates: true,
      });
      return count;
    });
    if (added > 0) this.logger.log(`Added ${added} help article(s)`);
  }
}
