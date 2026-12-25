import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { AuditLogService, AuditOutcome } from '../admin/audit-logs/audit-log.service';
import type { AuthenticatedAdministrator } from '../authentication/admin/admin-session.service';
import { isUuid } from '../authentication/admin/account/uuid';
import { HELP_AUDIT as AUDIT, HELP_ICONS, HELP_RULES as RULES } from './help.constants';
import { HelpFeedbackService, NO_FEEDBACK } from './help-feedback.service';
import { keyTaken, orderMismatch, tooMany, topicNotEmpty, topicNotFound } from './help.errors';
import {
  articleSummary,
  slugify,
  topicView,
  uniqueSlug,
  type AdminHelpOverviewView,
  type AdminTopicView,
} from './help-views';

type Admin = AuthenticatedAdministrator;

const NAME = { select: { firstName: true, lastName: true } } as const;
export const ARTICLE_INCLUDE = {
  draftUpdatedBy: NAME,
  publishedBy: NAME,
} satisfies Prisma.HelpArticleInclude;
const ORDER = [
  { position: 'asc' },
  { createdAt: 'asc' },
] satisfies Prisma.HelpTopicOrderByWithRelationInput[];

export interface TopicInput {
  readonly title: string;
  readonly description?: string;
  readonly icon: string;
  readonly key?: string;
}

export interface TopicChanges {
  readonly title?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly visible?: boolean;
}

/** Records a Help centre change in the audit log (never fails the change). */
export function recordHelp(
  audit: AuditLogService,
  admin: Admin,
  action: string,
  context: RequestContext,
  metadata: Prisma.InputJsonObject,
): Promise<void> {
  return audit.recordSafely({
    action,
    outcome: AuditOutcome.SUCCESS,
    administratorId: admin.id,
    email: admin.email,
    context,
    metadata,
  });
}

/** True when `ids` is exactly the ids of the list, in any order. */
export function sameIds(ids: readonly string[], current: readonly { id: string }[]): boolean {
  if (ids.length !== current.length) return false;
  const known = new Set(current.map((row) => row.id));
  return ids.every((id) => known.has(id)) && new Set(ids).size === ids.length;
}

/** Support › Help centre: the topics, and the whole tree the page lists. */
@Injectable()
export class AdminHelpTopicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly feedback: HelpFeedbackService,
  ) {}

  /** Every topic in order with its articles in order (the page pages them itself). */
  async overview(): Promise<AdminHelpOverviewView> {
    const topics = await this.prisma.helpTopic.findMany({
      orderBy: ORDER,
      include: { articles: { orderBy: ORDER, include: ARTICLE_INCLUDE } },
    });
    const feedback = await this.feedback.statsFor(
      topics.flatMap((topic) => topic.articles.map((article) => article.id)),
    );
    return {
      topics: topics.map((topic) => ({
        ...topicView(topic, topic.articles),
        articles: topic.articles.map((article) => ({
          ...articleSummary(article),
          feedback: feedback.get(article.id) ?? NO_FEEDBACK,
        })),
      })),
      icons: HELP_ICONS,
    };
  }

  async create(admin: Admin, input: TopicInput, context: RequestContext): Promise<AdminTopicView> {
    const existing = await this.prisma.helpTopic.findMany({
      select: { key: true, position: true },
    });
    if (existing.length >= RULES.maxTopics) throw tooMany(RULES.maxTopics);
    const taken = new Set(existing.map((topic) => topic.key));
    if (input.key && taken.has(input.key)) throw keyTaken(input.key);
    const key = input.key ?? uniqueSlug(slugify(input.title, RULES.keyMax), taken, RULES.keyMax);
    const position = existing.reduce((max, topic) => Math.max(max, topic.position + 1), 0);
    const topic = await this.prisma.helpTopic
      .create({
        data: {
          key,
          title: input.title,
          description: input.description ?? '',
          icon: input.icon,
          position,
        },
      })
      .catch((error: unknown) => {
        throw isUniqueViolation(error) ? keyTaken(key) : error;
      });
    await recordHelp(this.audit, admin, AUDIT.topicCreated, context, {
      helpTopicId: topic.id,
      title: topic.title,
      key: topic.key,
    });
    return topicView(topic, []);
  }

  async update(
    admin: Admin,
    id: string,
    changes: TopicChanges,
    context: RequestContext,
  ): Promise<AdminTopicView> {
    const current = await this.find(id);
    const topic = await this.prisma.helpTopic.update({
      where: { id: current.id },
      data: {
        ...(changes.title !== undefined ? { title: changes.title } : {}),
        ...(changes.description !== undefined ? { description: changes.description } : {}),
        ...(changes.icon !== undefined ? { icon: changes.icon } : {}),
        ...(changes.visible !== undefined ? { visible: changes.visible } : {}),
      },
      include: { articles: { select: { publishedVersion: true } } },
    });
    const changed = (Object.keys(changes) as (keyof TopicChanges)[]).filter(
      (field) => changes[field] !== undefined && changes[field] !== current[field],
    );
    if (changed.length > 0) {
      await recordHelp(this.audit, admin, AUDIT.topicUpdated, context, {
        helpTopicId: topic.id,
        title: topic.title,
        changed,
        ...(changes.visible !== undefined && changes.visible !== current.visible
          ? { visible: changes.visible }
          : {}),
      });
    }
    return topicView(topic, topic.articles);
  }

  /** Only an empty topic can be deleted, so no article is lost by accident. */
  async remove(admin: Admin, id: string, context: RequestContext): Promise<void> {
    const topic = await this.find(id);
    const articles = await this.prisma.helpArticle.count({ where: { topicId: topic.id } });
    if (articles > 0) throw topicNotEmpty(articles);
    await this.prisma.helpTopic.delete({ where: { id: topic.id } });
    await recordHelp(this.audit, admin, AUDIT.topicDeleted, context, {
      title: topic.title,
      key: topic.key,
    });
  }

  async reorder(
    admin: Admin,
    ids: readonly string[],
    context: RequestContext,
  ): Promise<AdminHelpOverviewView> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.helpTopic.findMany({ select: { id: true } });
      if (!sameIds(ids, current)) throw orderMismatch();
      for (const [position, id] of ids.entries()) {
        await tx.helpTopic.update({ where: { id }, data: { position } });
      }
    });
    await recordHelp(this.audit, admin, AUDIT.topicsReordered, context, { count: ids.length });
    return this.overview();
  }

  private async find(id: string) {
    const topic = isUuid(id) ? await this.prisma.helpTopic.findUnique({ where: { id } }) : null;
    if (!topic) throw topicNotFound();
    return topic;
  }
}

/** Postgres refused a duplicate value of a unique column. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
