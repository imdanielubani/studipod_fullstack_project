import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { downloadFileName } from './resource-file';
import { fileTypeName } from './resource-uploads.service';
import {
  RESOURCE_SELECT,
  resourceView,
  type ResourceRow,
  type ResourceView,
} from './resource-views';
import { RESOURCE_RULES as RULES } from './resources.constants';
import { filesUnavailable, invalidField } from './resources.errors';

/** What a new resource is for: one exam or a whole category, with an optional subject. */
export interface ResourceScopeInput {
  readonly examId?: string | null;
  readonly categoryId?: string | null;
  readonly topic?: string | null;
}

export interface ResourceScope {
  readonly examId: string | null;
  readonly categoryId: string | null;
  readonly topic: string | null;
}

/** A short-lived link that saves the file under its title. */
export interface ResourceDownloadView {
  readonly url: string;
  readonly fileName: string;
  readonly expiresAt: string;
  readonly downloadCount: number;
}

export interface CatalogueOption {
  readonly id: string;
  readonly name: string;
}

export interface ExamOption extends CatalogueOption {
  readonly categoryId: string | null;
  readonly countryCode: string;
  /** Subjects from its syllabus a resource can be filed under. */
  readonly topics: readonly string[];
}

/** Exams and categories a resource can be for, as the forms and filters list them. */
export interface ResourceOptionsView {
  readonly exams: readonly ExamOption[];
  readonly categories: readonly CatalogueOption[];
}

/**
 * The parts of the Resource library the candidate routes and admin routes share: checking
 * what a resource is for against the catalogue, loading views, the catalogue options and
 * signed download links (which count the download when a candidate asks).
 */
@Injectable()
export class ResourceRecords {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  photoUrl = (key: string | null): string | null => this.storage.publicUrlOrNull(key);

  view(row: ResourceRow): ResourceView {
    return resourceView(row, this.photoUrl);
  }

  async find(id: string): Promise<ResourceRow | null> {
    if (!isUuid(id)) return null;
    return this.prisma.resource.findUnique({ where: { id }, select: RESOURCE_SELECT });
  }

  /**
   * Exactly one of an exam or a category, both in the catalogue (candidates only see live
   * exams). A subject must be one the exam's syllabus lists.
   */
  async scope(input: ResourceScopeInput, liveOnly: boolean): Promise<ResourceScope> {
    const examId = input.examId?.trim() || null;
    const categoryId = input.categoryId?.trim() || null;
    const topic = input.topic?.trim() || null;
    if ((examId === null) === (categoryId === null)) {
      throw invalidField('examId', 'oneOf', 'Choose an exam or a whole exam category.');
    }
    if (examId) {
      const exam = await this.prisma.catalogueExam.findUnique({
        where: { id: examId },
        select: { status: true, covers: true },
      });
      if (!exam || (liveOnly && exam.status !== 'LIVE')) {
        throw invalidField('examId', 'unknown', 'Choose an exam from the list.');
      }
      if (topic && !exam.covers.includes(topic)) {
        throw invalidField('topic', 'unknown', 'Choose a subject from the exam’s syllabus.');
      }
      return { examId, categoryId: null, topic };
    }
    if (topic) throw invalidField('topic', 'examOnly', 'Subjects go with one exam.');
    const category = await this.prisma.catalogueProfessionGroup.findUnique({
      where: { id: categoryId ?? '' },
      select: { id: true },
    });
    if (!category) throw invalidField('categoryId', 'unknown', 'Choose a category from the list.');
    return { examId: null, categoryId, topic: null };
  }

  async options(liveOnly: boolean): Promise<ResourceOptionsView> {
    const [exams, categories] = await Promise.all([
      this.prisma.catalogueExam.findMany({
        where: liveOnly ? { status: 'LIVE' } : {},
        orderBy: [{ name: 'asc' }],
        select: { id: true, name: true, groupId: true, countryCode: true, covers: true },
      }),
      this.prisma.catalogueProfessionGroup.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true },
      }),
    ]);
    return {
      exams: exams.map((exam) => ({
        id: exam.id,
        name: exam.name,
        categoryId: exam.groupId,
        countryCode: exam.countryCode,
        topics: exam.covers,
      })),
      categories,
    };
  }

  /** Category ids of these exams (resources for a whole category show for them too). */
  async categoriesOf(examIds: readonly string[]): Promise<string[]> {
    if (examIds.length === 0) return [];
    const rows = await this.prisma.catalogueExam.findMany({
      where: { id: { in: [...examIds] }, groupId: { not: null } },
      select: { groupId: true },
    });
    return [...new Set(rows.flatMap((row) => (row.groupId ? [row.groupId] : [])))];
  }

  /**
   * A signed link that saves the file as "<title>.<ext>" (Content-Disposition attachment),
   * valid for a few minutes. With a candidate, the download is recorded first: the total
   * goes up, and the candidate is added to (or counted again in) the people who downloaded.
   */
  async downloadLink(
    row: Pick<ResourceRow, 'id' | 'title' | 'fileType'> & {
      readonly fileKey: string;
      readonly contentType: string;
    },
    userId: string | null,
    now: Date = new Date(),
  ): Promise<ResourceDownloadView> {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    const fileName = downloadFileName(row.title, fileTypeName(row.fileType));
    const link = await this.storage.signedPrivateDownloadUrl(
      row.fileKey,
      { fileName, contentType: row.contentType },
      RULES.downloadLinkSeconds,
      now,
    );
    const downloadCount = userId
      ? await this.record(row.id, userId, now)
      : await this.countOf(row.id);
    return { url: link.url, fileName, expiresAt: link.expiresAt.toISOString(), downloadCount };
  }

  private async record(resourceId: string, userId: string, now: Date): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      await tx.resourceDownload.create({ data: { resourceId, userId, createdAt: now } });
      await tx.$executeRaw`
        INSERT INTO resource_downloaders (resource_id, user_id, downloads, first_downloaded_at, last_downloaded_at)
        VALUES (${resourceId}::uuid, ${userId}::uuid, 1, ${now}, ${now})
        ON CONFLICT (resource_id, user_id)
        DO UPDATE SET downloads = resource_downloaders.downloads + 1, last_downloaded_at = EXCLUDED.last_downloaded_at`;
      const updated = await tx.resource.update({
        where: { id: resourceId },
        data: { downloadCount: { increment: 1 } },
        select: { downloadCount: true },
      });
      return updated.downloadCount;
    });
  }

  private async countOf(resourceId: string): Promise<number> {
    const row = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { downloadCount: true },
    });
    return row?.downloadCount ?? 0;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}
