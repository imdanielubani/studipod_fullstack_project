import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import type { AuthenticatedAdministrator } from '../authentication/admin/admin-session.service';
import { isUuid } from '../authentication/admin/account/uuid';
import {
  ARTICLE_INCLUDE,
  isUniqueViolation,
  recordHelp,
  sameIds,
} from './admin-help-topics.service';
import { HELP_AUDIT as AUDIT, HELP_RULES as RULES } from './help.constants';
import {
  articleNotFound,
  bodyTooLarge,
  draftChanged,
  incomplete,
  nothingToPublish,
  notPublished,
  orderMismatch,
  slugTaken,
  tooMany,
  topicNotFound,
  unknownRelated,
  versionNotFound,
} from './help.errors';
import {
  articleDetail,
  articleStatus,
  articleSummary,
  bodyBytes,
  normaliseBody,
  slugify,
  uniqueSlug,
  versionDetailView,
  versionView,
  type AdminArticleDetailView,
  type AdminArticleSummaryView,
  type HelpVersionDetailView,
  type HelpVersionPage,
} from './help-views';

type Admin = AuthenticatedAdministrator;

const NAME = { select: { firstName: true, lastName: true } } as const;
const DETAIL_INCLUDE = { ...ARTICLE_INCLUDE, topic: true } as const;
const ORDER = [{ position: 'asc' as const }, { createdAt: 'asc' as const }];

export interface ArticleInput {
  readonly topicId: string;
  readonly title: string;
  readonly summary?: string;
  readonly body?: string;
  readonly slug?: string;
}

export interface ArticleChanges {
  readonly topicId?: string;
  readonly slug?: string;
  readonly isListed?: boolean;
  readonly related?: readonly string[];
}

export interface DraftInput {
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly revision?: number;
}

/**
 * Support › Help centre articles: drafts anyone with help.manage can save, publishing
 * (candidates read the published text until the next publish), unpublishing, settings
 * (topic, address, listed, related), order, the version history and restoring. No emailed
 * code: help text is public guidance, not a legal or account change. Every change is audited.
 */
@Injectable()
export class AdminHelpArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async get(id: string): Promise<AdminArticleDetailView> {
    const row = await this.row(id);
    return articleDetail(row, row.topic);
  }

  async create(
    admin: Admin,
    input: ArticleInput,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    const topic = await this.topic(input.topicId);
    const body = normaliseBody(input.body ?? '');
    this.checkSize(body);
    const count = await this.prisma.helpArticle.count({ where: { topicId: topic.id } });
    if (count >= RULES.maxArticlesPerTopic) throw tooMany(RULES.maxArticlesPerTopic);
    const slug = input.slug ?? (await this.freeSlug(slugify(input.title)));
    const created = await this.prisma.helpArticle
      .create({
        data: {
          slug,
          topicId: topic.id,
          position: await this.nextPosition(topic.id),
          draftTitle: input.title,
          draftSummary: input.summary ?? '',
          draftBody: body,
          draftUpdatedById: admin.id,
        },
      })
      .catch((error: unknown) => {
        throw isUniqueViolation(error) ? slugTaken(slug) : error;
      });
    await recordHelp(this.audit, admin, AUDIT.articleCreated, context, {
      helpArticleId: created.id,
      title: input.title,
      slug,
      topic: topic.title,
    });
    return this.get(created.id);
  }

  /** Topic, address, listed and related change at once (they aren't part of the draft). */
  async update(
    admin: Admin,
    id: string,
    changes: ArticleChanges,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    const row = await this.row(id);
    const moving = changes.topicId !== undefined && changes.topicId !== row.topicId;
    const target = moving ? await this.topic(changes.topicId) : row.topic;
    const renaming = changes.slug !== undefined && changes.slug !== row.slug;
    if (changes.related)
      await this.checkRelated(changes.related, changes.slug ?? row.slug, row.slug);
    await this.prisma
      .$transaction(async (tx) => {
        await tx.helpArticle.update({
          where: { id: row.id },
          data: {
            ...(moving ? { topicId: target.id, position: await this.nextPosition(target.id) } : {}),
            ...(renaming ? { slug: changes.slug } : {}),
            ...(changes.isListed !== undefined ? { isListed: changes.isListed } : {}),
            ...(changes.related ? { relatedSlugs: [...changes.related] } : {}),
          },
        });
        if (renaming) {
          await tx.$executeRaw`UPDATE help_articles SET related_slugs = array_replace(related_slugs, ${row.slug}::varchar, ${changes.slug}::varchar) WHERE ${row.slug}::varchar = ANY(related_slugs)`;
        }
      })
      .catch((error: unknown) => {
        throw isUniqueViolation(error) ? slugTaken(changes.slug ?? row.slug) : error;
      });
    const changed = (Object.keys(changes) as (keyof ArticleChanges)[]).filter(
      (field) => changes[field] !== undefined,
    );
    if (changed.length > 0) {
      await recordHelp(this.audit, admin, AUDIT.articleUpdated, context, {
        helpArticleId: row.id,
        title: row.draftTitle,
        slug: changes.slug ?? row.slug,
        changed,
        ...(moving ? { topic: target.title } : {}),
      });
    }
    return this.get(row.id);
  }

  async remove(admin: Admin, id: string, context: RequestContext): Promise<void> {
    const row = await this.row(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.helpArticle.delete({ where: { id: row.id } });
      await tx.$executeRaw`UPDATE help_articles SET related_slugs = array_remove(related_slugs, ${row.slug}::varchar) WHERE ${row.slug}::varchar = ANY(related_slugs)`;
    });
    await recordHelp(this.audit, admin, AUDIT.articleDeleted, context, {
      title: row.draftTitle,
      slug: row.slug,
      wasPublished: row.publishedVersion !== null,
    });
  }

  async reorder(
    admin: Admin,
    topicId: string,
    ids: readonly string[],
    context: RequestContext,
  ): Promise<AdminArticleSummaryView[]> {
    const topic = await this.topic(topicId);
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.helpArticle.findMany({
        where: { topicId: topic.id },
        select: { id: true },
      });
      if (!sameIds(ids, current)) throw orderMismatch();
      for (const [position, id] of ids.entries()) {
        await tx.helpArticle.update({ where: { id }, data: { position } });
      }
    });
    await recordHelp(this.audit, admin, AUDIT.articlesReordered, context, {
      helpTopicId: topic.id,
      title: topic.title,
      count: ids.length,
    });
    const rows = await this.prisma.helpArticle.findMany({
      where: { topicId: topic.id },
      orderBy: ORDER,
      include: ARTICLE_INCLUDE,
    });
    return rows.map((row) => articleSummary(row));
  }

  async saveDraft(
    admin: Admin,
    id: string,
    input: DraftInput,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    const current = await this.row(id);
    const body = normaliseBody(input.body);
    const bytes = this.checkSize(body);
    const expected = input.revision ?? current.draftRevision;
    if (expected !== current.draftRevision) throw draftChanged(current.draftRevision);
    const same =
      input.title === current.draftTitle &&
      input.summary === current.draftSummary &&
      body === current.draftBody;
    if (same) return articleDetail(current, current.topic);
    const { count } = await this.prisma.helpArticle.updateMany({
      where: { id: current.id, draftRevision: expected },
      data: {
        draftTitle: input.title,
        draftSummary: input.summary,
        draftBody: body,
        draftRevision: { increment: 1 },
        draftUpdatedAt: new Date(),
        draftUpdatedById: admin.id,
      },
    });
    if (count === 0) throw draftChanged(current.draftRevision);
    await recordHelp(this.audit, admin, AUDIT.draftSaved, context, {
      helpArticleId: current.id,
      title: input.title,
      slug: current.slug,
      bodyBytes: bytes,
    });
    return this.get(current.id);
  }

  /** Makes the draft what candidates read, as the next version. */
  async publish(
    admin: Admin,
    id: string,
    revision: number | undefined,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    if (!isUuid(id)) throw articleNotFound();
    const published = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM help_articles WHERE id = ${id}::uuid FOR UPDATE`;
        const row = await tx.helpArticle.findUnique({
          where: { id },
          include: { ...ARTICLE_INCLUDE, versions: { orderBy: { version: 'desc' }, take: 1 } },
        });
        if (!row) throw articleNotFound();
        if (revision !== undefined && revision !== row.draftRevision) {
          throw draftChanged(row.draftRevision);
        }
        if (articleStatus(row) === 'published') throw nothingToPublish();
        if (!row.draftSummary.trim() || !row.draftBody.trim()) throw incomplete();
        const version = (row.versions[0]?.version ?? 0) + 1;
        const now = new Date();
        await tx.helpArticleVersion.create({
          data: {
            articleId: row.id,
            version,
            title: row.draftTitle,
            summary: row.draftSummary,
            body: row.draftBody,
            publishedAt: now,
            publishedById: admin.id,
          },
        });
        await tx.helpArticle.update({
          where: { id: row.id },
          data: {
            publishedVersion: version,
            publishedTitle: row.draftTitle,
            publishedSummary: row.draftSummary,
            publishedBody: row.draftBody,
            publishedAt: now,
            publishedById: admin.id,
            draftRestoredFrom: null,
          },
        });
        return { version, title: row.draftTitle, slug: row.slug, bytes: bodyBytes(row.draftBody) };
      },
      { timeout: 15_000 },
    );
    await recordHelp(this.audit, admin, AUDIT.published, context, {
      helpArticleId: id,
      title: published.title,
      slug: published.slug,
      version: published.version,
      bodyBytes: published.bytes,
    });
    return this.get(id);
  }

  /** Candidates stop seeing the article at once; the draft and history stay. */
  async unpublish(
    admin: Admin,
    id: string,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    const row = await this.row(id);
    if (row.publishedVersion === null) throw notPublished();
    await this.prisma.helpArticle.update({
      where: { id: row.id },
      data: {
        publishedVersion: null,
        publishedTitle: null,
        publishedSummary: null,
        publishedBody: null,
        publishedAt: null,
        publishedById: null,
      },
    });
    await recordHelp(this.audit, admin, AUDIT.unpublished, context, {
      helpArticleId: row.id,
      title: row.publishedTitle ?? row.draftTitle,
      slug: row.slug,
      version: row.publishedVersion,
    });
    return this.get(row.id);
  }

  async versions(id: string, page: number, pageSize: number): Promise<HelpVersionPage> {
    const row = await this.row(id);
    const [total, items] = await Promise.all([
      this.prisma.helpArticleVersion.count({ where: { articleId: row.id } }),
      this.prisma.helpArticleVersion.findMany({
        where: { articleId: row.id },
        orderBy: { version: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { publishedBy: NAME },
      }),
    ]);
    return {
      items: items.map((item) => versionView(item, row.publishedVersion)),
      total,
      page,
      pageSize,
    };
  }

  async version(id: string, version: number): Promise<HelpVersionDetailView> {
    const row = await this.row(id);
    return versionDetailView(await this.findVersion(row.id, version), row.publishedVersion);
  }

  /** Copies an old version into the draft (candidates see it only once it is published). */
  async restore(
    admin: Admin,
    id: string,
    version: number,
    revision: number | undefined,
    context: RequestContext,
  ): Promise<AdminArticleDetailView> {
    const row = await this.row(id);
    const found = await this.findVersion(row.id, version);
    const { count } = await this.prisma.helpArticle.updateMany({
      where: { id: row.id, draftRevision: revision ?? row.draftRevision },
      data: {
        draftTitle: found.title,
        draftSummary: found.summary,
        draftBody: found.body,
        draftRevision: { increment: 1 },
        draftRestoredFrom: found.version,
        draftUpdatedAt: new Date(),
        draftUpdatedById: admin.id,
      },
    });
    if (count === 0) throw draftChanged(row.draftRevision);
    await recordHelp(this.audit, admin, AUDIT.restored, context, {
      helpArticleId: row.id,
      title: found.title,
      slug: row.slug,
      version: found.version,
    });
    return this.get(row.id);
  }

  private async row(id: string) {
    const row = isUuid(id)
      ? await this.prisma.helpArticle.findUnique({ where: { id }, include: DETAIL_INCLUDE })
      : null;
    if (!row) throw articleNotFound();
    return row;
  }

  private async topic(id: string) {
    const topic = isUuid(id) ? await this.prisma.helpTopic.findUnique({ where: { id } }) : null;
    if (!topic) throw topicNotFound();
    return topic;
  }

  private async findVersion(articleId: string, version: number) {
    const found = Number.isSafeInteger(version)
      ? await this.prisma.helpArticleVersion.findUnique({
          where: { articleId_version: { articleId, version } },
          include: { publishedBy: NAME },
        })
      : null;
    if (!found) throw versionNotFound();
    return found;
  }

  private checkSize(body: string): number {
    const bytes = bodyBytes(body);
    if (bytes > RULES.bodyMaxBytes) throw bodyTooLarge(bytes);
    return bytes;
  }

  private async nextPosition(topicId: string): Promise<number> {
    const last = await this.prisma.helpArticle.findFirst({
      where: { topicId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    return (last?.position ?? -1) + 1;
  }

  private async freeSlug(base: string): Promise<string> {
    const rows = await this.prisma.helpArticle.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    return uniqueSlug(base, new Set(rows.map((row) => row.slug)), RULES.slugMax);
  }

  /** Related articles must exist and not be the article itself. */
  private async checkRelated(
    related: readonly string[],
    slug: string,
    currentSlug: string,
  ): Promise<void> {
    const self = related.filter((value) => value === slug || value === currentSlug);
    const rows = await this.prisma.helpArticle.findMany({
      where: { slug: { in: [...related] } },
      select: { slug: true },
    });
    const known = new Set(rows.map((row) => row.slug));
    const missing = related.filter((value) => !known.has(value));
    if (self.length > 0 || missing.length > 0) throw unknownRelated([...self, ...missing]);
  }
}
