import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { FeedUpload, Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  FEED_CANDIDATE_RULES as RULES,
  type FeedAspect,
  type FeedAudienceName,
} from '../../modules/feed/feed.constants';
import { FeedContextService, type FeedViewer } from './feed-context.service';
import {
  emailNotVerified,
  feedNotFound,
  invalidField,
  postingPaused,
  uploadNotFound,
  videoTooLong,
} from './feed.errors';
import {
  planMediaEdit,
  type ExistingMedia,
  type MediaEditItem,
  type MediaEditPlan,
} from './feed-media-edit';
import { FeedPresenterService } from './feed-presenter.service';
import { AUDIENCE_TO_DB, postInclude, type FeedPostView } from './feed-views';

/** Whether the candidate can share in the feed now, and why not. */
export interface FeedPostingStatusView {
  readonly canPost: boolean;
  readonly reason: 'emailNotVerified' | 'paused' | null;
  readonly pausedUntil: string | null;
  /** My exams, for "Exam candidates" in the composer. */
  readonly exams: readonly { readonly id: string; readonly name: string }[];
  /** Their next post waits for an administrator (they have never had one approved). */
  readonly needsReview: boolean;
}

export interface NewPostInput {
  readonly caption: string;
  readonly audience: FeedAudienceName;
  readonly examIds: readonly string[];
  readonly aspect: FeedAspect;
  readonly commentsOff: boolean;
  readonly media: readonly { readonly uploadId: string; readonly alt: string }[];
}

export interface NewReelInput {
  readonly uploadId: string;
  readonly caption: string;
  readonly audience: FeedAudienceName;
  readonly examIds: readonly string[];
  readonly commentsOff: boolean;
  readonly startMs: number;
  readonly endMs: number;
}

export interface PostChanges {
  readonly caption?: string;
  readonly audience?: FeedAudienceName;
  readonly examIds?: readonly string[];
  readonly commentsOff?: boolean;
  readonly alts?: readonly { readonly mediaId: string; readonly alt: string }[];
  /** The full, ordered media list after the change. Its words win over `alts`. */
  readonly media?: readonly MediaEditItem[];
}

interface MediaEdit {
  readonly plan: MediaEditPlan;
  readonly uploads: Map<string, FeedUpload>;
}

/** Sharing, changing and deleting the candidate's own posts and reels. */
@Injectable()
export class FeedPostingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly context: FeedContextService,
    private readonly presenter: FeedPresenterService,
  ) {}

  async status(userId: string): Promise<FeedPostingStatusView> {
    const now = new Date();
    const [viewer, pause, needsReview, catalogue] = await Promise.all([
      this.context.viewer(userId),
      this.activePause(userId, now),
      this.needsReview(userId),
      this.context.catalogue(),
    ]);
    const reason = !viewer.isEmailVerified ? 'emailNotVerified' : pause ? 'paused' : null;
    return {
      canPost: reason === null,
      reason,
      pausedUntil: pause ? pause.until.toISOString() : null,
      exams: viewer.examIds.map((id) => ({ id, name: catalogue.exam(id)?.name ?? id })),
      needsReview,
    };
  }

  /** Refuses when the email isn't confirmed or posting is paused. */
  async requireCanPost(userId: string, now: Date): Promise<FeedViewer> {
    const [viewer, pause] = await Promise.all([
      this.context.viewer(userId),
      this.activePause(userId, now),
    ]);
    if (!viewer.isEmailVerified) throw emailNotVerified();
    if (pause) throw postingPaused(pause.until);
    return viewer;
  }

  async createPost(userId: string, input: NewPostInput): Promise<FeedPostView> {
    const now = new Date();
    const viewer = await this.requireCanPost(userId, now);
    const examIds = this.checkAudience(viewer, input.audience, input.examIds);
    const caption = input.caption.trim();
    if (!caption && input.media.length === 0) {
      throw invalidField('caption', 'isNotEmpty', 'Write something or add a photo or video.');
    }
    const ids = input.media.map((item) => item.uploadId);
    if (new Set(ids).size !== ids.length) {
      throw invalidField('media', 'unique', 'Each photo or video can be added once.');
    }
    const uploads = await this.uploadsOf(userId, ids);
    const held = await this.needsReview(userId);
    const post = await this.prisma.$transaction(async (tx) => {
      const created = await tx.feedPost.create({
        data: {
          kind: 'POST',
          authorId: userId,
          text: caption,
          audience: AUDIENCE_TO_DB[input.audience],
          examId: examIds[0] ?? null,
          aspect: input.aspect,
          commentsOff: input.commentsOff,
          status: held ? 'HELD' : 'LIVE',
          publishedAt: held ? null : now,
          exams: { create: examIds.map((examId) => ({ examId })) },
          photos: {
            create: input.media.map((item, index) => {
              const upload = uploads.get(item.uploadId)!;
              return {
                position: index + 1,
                kind: upload.kind,
                fileKey: upload.fileKey,
                fileName: upload.fileName,
                sizeBytes: upload.sizeBytes,
                contentType: upload.contentType,
                width: upload.width,
                height: upload.height,
                posterKey: upload.posterKey,
                durationSeconds: upload.durationSeconds,
                description: item.alt.trim() || null,
                status: held ? 'HELD' : 'LIVE',
              };
            }),
          },
        },
        select: { id: true },
      });
      await tx.feedUpload.deleteMany({ where: { id: { in: ids } } });
      return created;
    });
    return this.viewOf(viewer, post.id);
  }

  async createReel(userId: string, input: NewReelInput): Promise<FeedPostView> {
    const now = new Date();
    const viewer = await this.requireCanPost(userId, now);
    const examIds = this.checkAudience(viewer, input.audience, input.examIds);
    const upload = (await this.uploadsOf(userId, [input.uploadId])).get(input.uploadId)!;
    if (upload.kind !== 'VIDEO') {
      throw invalidField('uploadId', 'isVideo', 'Choose a video for your reel.');
    }
    const fileMs = (upload.durationSeconds ?? RULES.reelMaxSeconds) * 1000;
    if (input.endMs <= input.startMs || input.endMs > fileMs + 1000) {
      throw invalidField('endMs', 'range', 'Choose where the reel starts and ends again.');
    }
    const lengthMs = input.endMs - input.startMs;
    if (lengthMs > RULES.reelMaxSeconds * 1000) throw videoTooLong(RULES.reelMaxSeconds);
    if (lengthMs < RULES.reelMinSeconds * 1000) {
      throw invalidField('endMs', 'min', `Reels are at least ${RULES.reelMinSeconds} second long.`);
    }
    const held = await this.needsReview(userId);
    const post = await this.prisma.$transaction(async (tx) => {
      const created = await tx.feedPost.create({
        data: {
          kind: 'REEL',
          authorId: userId,
          text: input.caption.trim(),
          audience: AUDIENCE_TO_DB[input.audience],
          examId: examIds[0] ?? null,
          commentsOff: input.commentsOff,
          videoKey: upload.fileKey,
          videoContentType: upload.contentType,
          posterKey: upload.posterKey,
          durationSeconds: Math.max(1, Math.round(lengthMs / 1000)),
          trimStartMs: input.startMs,
          trimEndMs: input.endMs,
          status: held ? 'HELD' : 'LIVE',
          publishedAt: held ? null : now,
          exams: { create: examIds.map((examId) => ({ examId })) },
        },
        select: { id: true },
      });
      await tx.feedUpload.delete({ where: { id: upload.id } });
      return created;
    });
    return this.viewOf(viewer, post.id);
  }

  async update(userId: string, postId: string, changes: PostChanges): Promise<FeedPostView> {
    const viewer = await this.context.viewer(userId);
    const post = await this.prisma.feedPost.findFirst({
      where: { id: postId, authorId: userId, status: { not: 'REMOVED' } },
      select: {
        id: true,
        kind: true,
        status: true,
        text: true,
        audience: true,
        photos: {
          where: { status: { not: 'REMOVED' } },
          orderBy: { position: 'asc' },
          select: { id: true, fileKey: true, posterKey: true },
        },
      },
    });
    if (!post) throw feedNotFound();
    const data: Prisma.FeedPostUpdateInput = {};
    if (changes.caption !== undefined && changes.caption.trim() !== post.text) {
      data.text = changes.caption.trim();
      data.editedAt = new Date();
    }
    if (changes.commentsOff !== undefined) data.commentsOff = changes.commentsOff;
    const audienceChanged = changes.audience !== undefined || changes.examIds !== undefined;
    let examIds: string[] | null = null;
    if (audienceChanged) {
      const audience =
        changes.audience ??
        (Object.entries(AUDIENCE_TO_DB).find(([, value]) => value === post.audience)?.[0] as
          FeedAudienceName | undefined) ??
        'everyone';
      examIds = this.checkAudience(viewer, audience, changes.examIds ?? []);
      data.audience = AUDIENCE_TO_DB[audience];
      data.exam = examIds[0] ? { connect: { id: examIds[0] } } : { disconnect: true };
    }
    const media = changes.media ? await this.mediaEdit(userId, post, changes.media) : null;
    if (media?.plan.changed) data.editedAt = new Date();
    const text = changes.caption !== undefined ? changes.caption.trim() : post.text;
    const mediaCount = changes.media ? changes.media.length : post.photos.length;
    if (post.kind === 'POST' && !text && mediaCount === 0) {
      throw invalidField('caption', 'isNotEmpty', 'Write something or add a photo or video.');
    }
    // A full media list carries its own words for screen readers, so `alts` is ignored then.
    const alts = media ? [] : (changes.alts ?? []);
    const mediaIds = new Set(post.photos.map((photo) => photo.id));
    for (const item of alts) {
      if (!mediaIds.has(item.mediaId)) {
        throw invalidField('alts', 'mediaId', 'This photo isn’t in the post.');
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.feedPost.update({ where: { id: postId }, data });
      if (examIds) {
        await tx.feedPostExam.deleteMany({ where: { postId } });
        await tx.feedPostExam.createMany({
          data: examIds.map((examId) => ({ postId, examId })),
        });
      }
      for (const item of alts) {
        await tx.feedPhoto.update({
          where: { id: item.mediaId },
          data: { description: item.alt.trim() || null },
        });
      }
      if (media) await this.applyMediaEdit(tx, postId, post.status === 'HELD', media);
    });
    const keys = (media?.plan.removed ?? [])
      .flatMap((photo) => [photo.fileKey, photo.posterKey])
      .filter((key): key is string => Boolean(key));
    for (const key of keys) await this.storage.deletePrivateObjectSafely(key);
    return this.viewOf(viewer, postId);
  }

  /** Checks a new media list for a post: posts only, ids from the post, uploads of theirs. */
  private async mediaEdit(
    userId: string,
    post: { readonly kind: string; readonly photos: readonly ExistingMedia[] },
    items: readonly MediaEditItem[],
  ): Promise<MediaEdit> {
    if (post.kind !== 'POST') {
      throw invalidField(
        'media',
        'isPost',
        'A reel keeps its video. You can change its caption and who sees it.',
      );
    }
    const plan = planMediaEdit(post.photos, items);
    if (plan.add.length === 0) return { plan, uploads: new Map() };
    // Adding photos or videos is sharing: it needs a confirmed email and no pause.
    await this.requireCanPost(userId, new Date());
    const uploads = await this.uploadsOf(
      userId,
      plan.add.map((item) => item.uploadId),
    );
    return { plan, uploads };
  }

  /** Deletes what was left out, moves what stays and adds the new uploads, in `tx`. */
  private async applyMediaEdit(
    tx: Prisma.TransactionClient,
    postId: string,
    held: boolean,
    { plan, uploads }: MediaEdit,
  ): Promise<void> {
    if (plan.removed.length > 0) {
      await tx.feedPhoto.deleteMany({
        where: { postId, id: { in: plan.removed.map((photo) => photo.id) } },
      });
    }
    for (const item of plan.keep) {
      await tx.feedPhoto.update({
        where: { id: item.id },
        data: { position: item.position, description: item.description },
      });
    }
    if (plan.add.length === 0) return;
    await tx.feedPhoto.createMany({
      data: plan.add.map((item) => {
        const upload = uploads.get(item.uploadId)!;
        return {
          postId,
          position: item.position,
          kind: upload.kind,
          fileKey: upload.fileKey,
          fileName: upload.fileName,
          sizeBytes: upload.sizeBytes,
          contentType: upload.contentType,
          width: upload.width,
          height: upload.height,
          posterKey: upload.posterKey,
          durationSeconds: upload.durationSeconds,
          description: item.description,
          status: held ? 'HELD' : 'LIVE',
        };
      }),
    });
    const used = await tx.feedUpload.deleteMany({
      where: { id: { in: plan.add.map((item) => item.uploadId) } },
    });
    // Another request used one of the uploads in the meantime: undo everything.
    if (used.count !== plan.add.length) throw uploadNotFound();
  }

  /** Deletes the candidate's own post or reel with its files, comments and likes. */
  async remove(userId: string, postId: string): Promise<void> {
    const post = await this.prisma.feedPost.findFirst({
      where: { id: postId, authorId: userId },
      select: {
        videoKey: true,
        posterKey: true,
        photos: { select: { fileKey: true, posterKey: true } },
      },
    });
    if (!post) throw feedNotFound();
    await this.prisma.feedPost.delete({ where: { id: postId } });
    const keys = [
      post.videoKey,
      post.posterKey,
      ...post.photos.flatMap((photo) => [photo.fileKey, photo.posterKey]),
    ].filter((key): key is string => Boolean(key));
    for (const key of keys) await this.storage.deletePrivateObjectSafely(key);
  }

  private async viewOf(viewer: FeedViewer, postId: string): Promise<FeedPostView> {
    const record = await this.prisma.feedPost.findUniqueOrThrow({
      where: { id: postId },
      include: postInclude(viewer.id),
    });
    return this.presenter.post(viewer, record);
  }

  /** The exams for audience "exam": at least one, all from My exams. None otherwise. */
  private checkAudience(
    viewer: FeedViewer,
    audience: FeedAudienceName,
    examIds: readonly string[],
  ): string[] {
    if (audience !== 'exam') return [];
    const unique = [...new Set(examIds)];
    if (unique.length === 0) {
      throw invalidField('examIds', 'arrayMinSize', 'Choose at least one exam to share with.');
    }
    const mine = new Set(viewer.examIds);
    if (unique.some((id) => !mine.has(id))) {
      throw invalidField('examIds', 'isMyExam', 'You can only share with exams in My exams.');
    }
    return unique;
  }

  private async uploadsOf(
    userId: string,
    ids: readonly string[],
  ): Promise<Map<string, FeedUpload>> {
    if (ids.length === 0) return new Map();
    const since = new Date(Date.now() - RULES.uploadLifetimeMs);
    const rows = await this.prisma.feedUpload.findMany({
      where: { id: { in: [...ids] }, ownerId: userId, createdAt: { gte: since } },
    });
    if (rows.length !== ids.length) throw uploadNotFound();
    return new Map(rows.map((row) => [row.id, row]));
  }

  /** A first post: they have never had a post or reel go live. */
  private async needsReview(userId: string): Promise<boolean> {
    const published = await this.prisma.feedPost.count({
      where: { authorId: userId, publishedAt: { not: null } },
      take: 1,
    });
    return published === 0;
  }

  private activePause(userId: string, now: Date) {
    return this.prisma.feedPostingPause.findFirst({
      where: { userId, endedAt: null, startsAt: { lte: now }, until: { gt: now } },
      orderBy: { until: 'desc' },
      select: { until: true },
    });
  }
}
