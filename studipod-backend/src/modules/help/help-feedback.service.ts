import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { isUuid } from '../authentication/admin/account/uuid';
import { HELP_RULES as RULES } from './help.constants';
import { articleNotFound } from './help.errors';
import type { HelpFeedbackStatsView } from './help-views';

/** What a candidate answered under an article; all null before they answer. */
export interface MyHelpFeedbackView {
  readonly helpful: boolean | null;
  readonly comment: string | null;
  readonly answeredAt: string | null;
}

export interface HelpFeedbackInput {
  readonly helpful: boolean;
  readonly comment?: string | null;
}

export interface HelpFeedbackCommentView {
  readonly id: string;
  readonly comment: string;
  /** Full name of the candidate who wrote it. */
  readonly author: string;
  readonly answeredAt: string;
}

export interface AdminHelpFeedbackView extends HelpFeedbackStatsView {
  readonly comments: {
    readonly items: HelpFeedbackCommentView[];
    readonly total: number;
    readonly page: number;
    readonly pageSize: number;
  };
}

export const NO_FEEDBACK: HelpFeedbackStatsView = {
  helpful: 0,
  notHelpful: 0,
  total: 0,
  helpfulPercent: null,
};

/** Counts as shown in the admin dashboard: the share of "yes", rounded to a whole percent. */
export function feedbackStats(helpful: number, notHelpful: number): HelpFeedbackStatsView {
  const total = helpful + notHelpful;
  return {
    helpful,
    notHelpful,
    total,
    helpfulPercent: total === 0 ? null : Math.round((helpful / total) * 100),
  };
}

/** A comment is only kept with a "no", trimmed; blank means none. */
export function keptComment(input: HelpFeedbackInput): string | null {
  if (input.helpful) return null;
  const text = input.comment?.trim() ?? '';
  return text ? text.slice(0, RULES.feedbackCommentMax) : null;
}

const NOT_ANSWERED: MyHelpFeedbackView = { helpful: null, comment: null, answeredAt: null };

/**
 * "Was this helpful?" under Help articles. Each signed-in candidate has one answer per
 * article and may change it. Support › Help centre shows the counts and the comments.
 */
@Injectable()
export class HelpFeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /** The candidate's answer for a published article in a visible topic. */
  async mine(userId: string, slug: string): Promise<MyHelpFeedbackView> {
    const articleId = await this.liveArticleId(slug);
    const row = await this.prisma.helpArticleFeedback.findUnique({
      where: { articleId_userId: { articleId, userId } },
      select: { helpful: true, comment: true, updatedAt: true },
    });
    return row
      ? { helpful: row.helpful, comment: row.comment, answeredAt: row.updatedAt.toISOString() }
      : NOT_ANSWERED;
  }

  /** Saves the answer, replacing an earlier one. */
  async give(userId: string, slug: string, input: HelpFeedbackInput): Promise<MyHelpFeedbackView> {
    const articleId = await this.liveArticleId(slug);
    const values = { helpful: input.helpful, comment: keptComment(input) };
    const row = await this.prisma.helpArticleFeedback.upsert({
      where: { articleId_userId: { articleId, userId } },
      create: { articleId, userId, ...values },
      update: values,
      select: { helpful: true, comment: true, updatedAt: true },
    });
    return { helpful: row.helpful, comment: row.comment, answeredAt: row.updatedAt.toISOString() };
  }

  /** Counts per article, for the Help centre list. Articles with no answers are left out. */
  async statsFor(articleIds: readonly string[]): Promise<Map<string, HelpFeedbackStatsView>> {
    if (articleIds.length === 0) return new Map();
    const groups = await this.prisma.helpArticleFeedback.groupBy({
      by: ['articleId', 'helpful'],
      where: { articleId: { in: [...articleIds] } },
      _count: { _all: true },
    });
    const counts = new Map<string, { yes: number; no: number }>();
    for (const group of groups) {
      const entry = counts.get(group.articleId) ?? { yes: 0, no: 0 };
      counts.set(
        group.articleId,
        group.helpful
          ? { ...entry, yes: entry.yes + group._count._all }
          : { ...entry, no: entry.no + group._count._all },
      );
    }
    return new Map(
      [...counts].map(([articleId, { yes, no }]) => [articleId, feedbackStats(yes, no)]),
    );
  }

  /** An article's counts and its comments, newest first, a page at a time. */
  async forAdmin(
    articleId: string,
    page: number,
    pageSize: number,
  ): Promise<AdminHelpFeedbackView> {
    if (!isUuid(articleId)) throw articleNotFound();
    const exists = await this.prisma.helpArticle.findUnique({
      where: { id: articleId },
      select: { id: true },
    });
    if (!exists) throw articleNotFound();
    const commented = { articleId, helpful: false, comment: { not: null } };
    const [stats, total, rows] = await Promise.all([
      this.statsFor([articleId]),
      this.prisma.helpArticleFeedback.count({ where: commented }),
      this.prisma.helpArticleFeedback.findMany({
        where: commented,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          comment: true,
          updatedAt: true,
          user: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);
    return {
      ...(stats.get(articleId) ?? NO_FEEDBACK),
      comments: {
        items: rows.map((row) => ({
          id: row.id,
          comment: row.comment ?? '',
          author: `${row.user.firstName} ${row.user.lastName}`.trim(),
          answeredAt: row.updatedAt.toISOString(),
        })),
        total,
        page,
        pageSize,
      },
    };
  }

  private async liveArticleId(slug: string): Promise<string> {
    const row = await this.prisma.helpArticle.findFirst({
      where: { slug, publishedVersion: { not: null }, topic: { visible: true } },
      select: { id: true },
    });
    if (!row) throw articleNotFound();
    return row.id;
  }
}
