import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { AdminBell } from '../../modules/admin/bell/admin-bell.service';
import { REASON_TO_DB } from '../../modules/moderation/moderation.constants';
import {
  libraryOrder,
  libraryWhere,
  pageOf,
  pageView,
  type Page,
} from '../../modules/resources/resource-library';
import {
  ResourceRecords,
  type ResourceDownloadView,
  type ResourceOptionsView,
} from '../../modules/resources/resource-records.service';
import {
  ResourceUploadsService,
  type ResourceUploadView,
  type StartResourceUploadInput,
} from '../../modules/resources/resource-uploads.service';
import {
  RESOURCE_SELECT,
  fullName,
  scopeName,
  type ResourceRow,
  type ResourceView,
} from '../../modules/resources/resource-views';
import {
  RESOURCE_ADMIN_NOTICES as NOTICES,
  RESOURCE_PERMISSIONS as PERMISSIONS,
  type ResourceKind,
  type ResourceReportReason,
  type ResourceSort,
  type ResourceSource,
} from '../../modules/resources/resources.constants';
import {
  alreadyReported,
  emailNotVerified,
  invalidField,
  invalidState,
  notOwner,
  ownResource,
  resourceNotFound,
} from '../../modules/resources/resources.errors';
import { myExamChoices } from '../exams/my-exams-answers';
import type { OnboardingAnswers } from '../onboarding/onboarding.types';

export interface CandidateResourceView extends ResourceView {
  readonly isMine: boolean;
  readonly isReported: boolean;
}

export interface CandidateLibraryQuery {
  readonly search?: string;
  readonly examId?: string;
  readonly categoryId?: string;
  readonly type?: ResourceKind;
  readonly source?: ResourceSource;
  readonly myExams?: boolean;
  readonly sort?: ResourceSort;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface NewResourceInput {
  readonly uploadId: string;
  readonly title: string;
  readonly description?: string;
  readonly examId?: string;
  readonly categoryId?: string;
  readonly topic?: string;
}

const REASON_WORDS: Readonly<Record<ResourceReportReason, string>> = {
  spam: 'Spam',
  harassment: 'Harassment',
  offensive: 'Offensive',
  other: 'Other',
};

/** Resources other candidates may see: live, and added by StudiPod or an active account. */
const VISIBLE: Prisma.ResourceWhereInput = {
  status: 'LIVE',
  OR: [{ uploaderId: null }, { uploader: { status: 'ACTIVE' } }],
};

/**
 * Webapp Resource library: every signed-in candidate sees every live resource (no approval,
 * like Feed), filters and searches them, and downloads them through short-lived signed
 * links that save the file. Candidates with a confirmed email add their own (PDF, Word or
 * PowerPoint, up to 50 MB), edit their title and description, delete them and report
 * other people's. A new candidate resource tells administrators with resources.view in the
 * admin bell; a report does too.
 */
@Injectable()
export class ResourcesService {
  private readonly logger = new Logger(ResourcesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly records: ResourceRecords,
    private readonly uploads: ResourceUploadsService,
    private readonly bell: AdminBell,
  ) {}

  async options(userId: string): Promise<ResourceOptionsView & { myExamIds: string[] }> {
    const [options, myExamIds] = await Promise.all([
      this.records.options(true),
      this.myExamIds(userId),
    ]);
    return { ...options, myExamIds };
  }

  async list(userId: string, query: CandidateLibraryQuery): Promise<Page<CandidateResourceView>> {
    const { page, pageSize } = pageOf(query.page, query.pageSize);
    const myExamIds = query.myExams ? await this.myExamIds(userId) : undefined;
    const where: Prisma.ResourceWhereInput = {
      AND: [
        VISIBLE,
        ...libraryWhere({
          search: query.search,
          examId: query.examId,
          categoryId: query.categoryId,
          kind: query.type,
          source: query.source,
          ...(myExamIds
            ? { examIds: myExamIds, categoryIdsOfExams: await this.records.categoriesOf(myExamIds) }
            : {}),
        }),
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        orderBy: libraryOrder(query.sort ?? 'newest'),
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: RESOURCE_SELECT,
      }),
      this.prisma.resource.count({ where }),
    ]);
    return pageView(await this.views(userId, rows), page, pageSize, total);
  }

  /** The candidate's own resources, any status, newest first. */
  async mine(
    userId: string,
    pageNumber?: number,
    size?: number,
  ): Promise<Page<CandidateResourceView>> {
    const { page, pageSize } = pageOf(pageNumber, size);
    const where: Prisma.ResourceWhereInput = { uploaderId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        orderBy: libraryOrder('newest'),
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: RESOURCE_SELECT,
      }),
      this.prisma.resource.count({ where }),
    ]);
    return pageView(await this.views(userId, rows), page, pageSize, total);
  }

  async detail(userId: string, id: string): Promise<CandidateResourceView> {
    const row = await this.visible(userId, id);
    const [view] = await this.views(userId, [row]);
    return view as CandidateResourceView;
  }

  async startUpload(userId: string, input: StartResourceUploadInput): Promise<ResourceUploadView> {
    await this.requireCanAdd(userId);
    return this.uploads.start({ kind: 'candidate', id: userId }, input);
  }

  /**
   * Finishes an upload: the stored file is checked, then the resource is created and visible
   * to everyone at once. Administrators with resources.view get a bell notice.
   */
  async create(userId: string, input: NewResourceInput): Promise<CandidateResourceView> {
    const person = await this.requireCanAdd(userId);
    const scope = await this.records.scope(input, true);
    const upload = await this.uploads.check({ kind: 'candidate', id: userId }, input.uploadId);
    const created = await this.prisma.$transaction(async (tx) => {
      if (!(await this.uploads.claimIn(tx, upload.id)))
        throw invalidState('This upload was used already.');
      return tx.resource.create({
        data: {
          title: input.title.trim(),
          description: input.description?.trim() ?? '',
          ...scope,
          uploaderId: userId,
          fileKey: upload.fileKey,
          fileType: upload.fileType,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
          originalFileName: upload.fileName,
        },
        select: RESOURCE_SELECT,
      });
    });
    await this.bell.notifyHolders(PERMISSIONS.view, {
      type: NOTICES.added,
      title: `New resource from ${fullName(person)}`,
      body: `${created.title}, for ${scopeName(created)}.`,
      link: `/resources/${created.id}`,
    });
    const [view] = await this.views(userId, [created]);
    return view as CandidateResourceView;
  }

  async update(
    userId: string,
    id: string,
    change: { readonly title?: string; readonly description?: string },
  ): Promise<CandidateResourceView> {
    const row = await this.own(userId, id);
    if (change.title === undefined && change.description === undefined) {
      throw invalidField('title', 'isNotEmpty', 'Change the title or the description.');
    }
    const updated = await this.prisma.resource.update({
      where: { id: row.id },
      data: {
        ...(change.title === undefined ? {} : { title: change.title.trim() }),
        ...(change.description === undefined ? {} : { description: change.description.trim() }),
        editedAt: new Date(),
      },
      select: RESOURCE_SELECT,
    });
    const [view] = await this.views(userId, [updated]);
    return view as CandidateResourceView;
  }

  /** Deletes the candidate's own resource, with its file, downloads and reports. */
  async remove(userId: string, id: string): Promise<void> {
    const row = await this.own(userId, id);
    const stored = await this.prisma.resource.delete({
      where: { id: row.id },
      select: { fileKey: true },
    });
    await this.storage.deletePrivateObjectSafely(stored.fileKey);
  }

  async download(userId: string, id: string): Promise<ResourceDownloadView> {
    const row = await this.visible(userId, id);
    if (row.status !== 'LIVE') {
      throw invalidState('This resource was removed by StudiPod, so it can’t be downloaded.');
    }
    const file = await this.prisma.resource.findUniqueOrThrow({
      where: { id: row.id },
      select: { fileKey: true, contentType: true },
    });
    return this.records.downloadLink({ ...row, ...file }, userId);
  }

  async report(
    userId: string,
    id: string,
    input: { readonly reason: ResourceReportReason; readonly details?: string },
  ): Promise<void> {
    const row = await this.visible(userId, id);
    if (row.uploaderId === userId) throw ownResource();
    if (input.reason === 'other' && !input.details?.trim()) {
      throw invalidField('details', 'required', 'Tell us what is wrong with it.');
    }
    try {
      await this.prisma.resourceReport.create({
        data: {
          resourceId: row.id,
          reporterId: userId,
          reason: REASON_TO_DB[input.reason],
          details: input.details?.trim() || null,
        },
      });
    } catch (error: unknown) {
      // The partial unique index keeps one open report per person per resource.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyReported();
      }
      throw error;
    }
    await this.bell.notifyHolders(PERMISSIONS.view, {
      type: NOTICES.reported,
      title: `Resource reported: ${row.title}`,
      body: `Reason: ${REASON_WORDS[input.reason]}.`,
      link: `/resources/${row.id}`,
    });
  }

  /** A resource the candidate may open: visible to everyone, or their own in any status. */
  private async visible(userId: string, id: string): Promise<ResourceRow> {
    const row = await this.records.find(id);
    if (!row) throw resourceNotFound();
    if (row.uploaderId === userId) return row;
    const uploaderActive = row.uploader === null || row.uploader.status === 'ACTIVE';
    if (row.status !== 'LIVE' || !uploaderActive) throw resourceNotFound();
    return row;
  }

  private async own(userId: string, id: string): Promise<ResourceRow> {
    const row = await this.visible(userId, id);
    if (row.uploaderId !== userId) throw notOwner();
    return row;
  }

  private async requireCanAdd(userId: string): Promise<{ firstName: string; lastName: string }> {
    const person = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { firstName: true, lastName: true, emailVerifiedAt: true },
    });
    if (!person.emailVerifiedAt) throw emailNotVerified();
    this.uploads.requireStorage();
    return person;
  }

  private async myExamIds(userId: string): Promise<string[]> {
    const onboarding = await this.prisma.candidateOnboarding.findUnique({
      where: { userId },
      select: { answers: true },
    });
    const answers = (onboarding?.answers ?? {}) as OnboardingAnswers;
    return [...new Set(myExamChoices(answers).map((choice) => choice.examId))];
  }

  private async views(
    userId: string,
    rows: readonly ResourceRow[],
  ): Promise<CandidateResourceView[]> {
    if (rows.length === 0) return [];
    const reported = new Set(
      (
        await this.prisma.resourceReport.findMany({
          where: {
            reporterId: userId,
            status: 'OPEN',
            resourceId: { in: rows.map((row) => row.id) },
          },
          select: { resourceId: true },
        })
      ).map((report) => report.resourceId),
    );
    return rows.map((row) => ({
      ...this.records.view(row),
      isMine: row.uploaderId === userId,
      isReported: reported.has(row.id),
    }));
  }
}
