import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import {
  checkFeedVideo,
  feedFileName,
  posterContentType,
  processFeedPhoto,
} from '../../modules/file-storage/feed-media';
import { FeedContextService } from './feed-context.service';
import {
  fileMissing,
  filesUnavailable,
  fileTooLarge,
  fileUnsupported,
  videoTooLong,
} from './feed.errors';
import { FeedPostingService } from './feed-posting.service';

const TOO_LARGE = 'FST_REQ_FILE_TOO_LARGE';

/** A photo or video ready to go in a post, as the composer shows it. */
export interface FeedUploadView {
  readonly id: string;
  readonly kind: 'photo' | 'video';
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly durationSeconds: number | null;
  readonly sizeBytes: number;
}

interface UploadParts {
  readonly file: { body: Buffer; fileName: string | undefined } | null;
  readonly poster: Buffer | null;
  readonly tooLarge: boolean;
  readonly broken: boolean;
}

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}

/**
 * Reads an upload: one file in `file`, and for a video optionally its cover still (JPG, PNG
 * or WebP) in `poster`. Anything else makes it broken. Never throws.
 */
async function readUploadParts(request: FastifyRequest): Promise<UploadParts> {
  if (!request.isMultipart()) return { file: null, poster: null, tooLarge: false, broken: true };
  let file: UploadParts['file'] = null;
  let poster: Buffer | null = null;
  let broken = false;
  try {
    const parts = request.parts({
      limits: { fileSize: RULES.videoMaxBytes, files: 2, fields: 0, parts: 2 },
    });
    for await (const part of parts) {
      if (part.type !== 'file') {
        broken = true;
        continue;
      }
      if (part.fieldname === 'file' && !file) {
        file = { body: await part.toBuffer(), fileName: part.filename || undefined };
      } else if (part.fieldname === 'poster' && !poster) {
        poster = await part.toBuffer();
      } else {
        broken = true;
        part.file.resume();
      }
    }
  } catch (error: unknown) {
    return { file: null, poster: null, tooLarge: errorCode(error) === TOO_LARGE, broken: true };
  }
  return { file, poster, tooLarge: false, broken };
}

/**
 * Photos and videos added in the composer. Each is uploaded on its own (so the webapp shows
 * real progress), checked from its contents, and kept in the private bucket. Sharing the
 * post uses them; anything not shared within a day is deleted.
 */
@Injectable()
export class FeedUploadsService {
  private readonly logger = new Logger(FeedUploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly context: FeedContextService,
    private readonly posting: FeedPostingService,
  ) {}

  async upload(userId: string, request: FastifyRequest): Promise<FeedUploadView> {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    await this.posting.requireCanPost(userId, new Date());
    const parts = await readUploadParts(request);
    if (parts.tooLarge) throw fileTooLarge(RULES.videoMaxBytes);
    if (parts.broken || !parts.file || parts.file.body.length === 0) throw fileMissing();
    await this.removeExpired(userId);
    const video = checkFeedVideo(parts.file.body);
    return video
      ? this.saveVideo(userId, parts.file, parts.poster, video)
      : this.savePhoto(userId, parts.file);
  }

  private async savePhoto(
    userId: string,
    file: NonNullable<UploadParts['file']>,
  ): Promise<FeedUploadView> {
    if (file.body.length > RULES.photoMaxBytes) throw fileTooLarge(RULES.photoMaxBytes);
    const photo = await processFeedPhoto(file.body);
    if (!photo) throw fileUnsupported();
    const key = `feed/${userId}/${randomUUID()}.${photo.extension}`;
    await this.storage.putPrivateObject({
      key,
      body: photo.body,
      contentType: photo.contentType,
    });
    const record = await this.prisma.feedUpload.create({
      data: {
        ownerId: userId,
        kind: 'PHOTO',
        fileKey: key,
        contentType: photo.contentType,
        fileName: feedFileName(file.fileName, photo.extension, 'photo'),
        sizeBytes: photo.body.length,
        width: photo.width,
        height: photo.height,
      },
    });
    return this.view(record);
  }

  private async saveVideo(
    userId: string,
    file: NonNullable<UploadParts['file']>,
    posterBody: Buffer | null,
    video: NonNullable<ReturnType<typeof checkFeedVideo>>,
  ): Promise<FeedUploadView> {
    if (video.durationSeconds !== null && video.durationSeconds > RULES.postVideoMaxSeconds) {
      throw videoTooLong(RULES.postVideoMaxSeconds);
    }
    const poster =
      posterBody && posterBody.length <= RULES.posterMaxBytes
        ? await processFeedPhoto(posterBody, RULES.posterMaxSide)
        : null;
    if (posterBody && !poster) throw fileUnsupported();
    const id = randomUUID();
    const key = `feed/${userId}/${id}.${video.extension}`;
    const posterKey = poster ? `feed/${userId}/${id}-cover.${poster.extension}` : null;
    await this.storage.putPrivateObject({
      key,
      body: file.body,
      contentType: video.contentType,
    });
    if (poster && posterKey) {
      await this.storage.putPrivateObject({
        key: posterKey,
        body: poster.body,
        contentType: poster.contentType,
      });
    }
    const record = await this.prisma.feedUpload.create({
      data: {
        ownerId: userId,
        kind: 'VIDEO',
        fileKey: key,
        contentType: video.contentType,
        fileName: feedFileName(file.fileName, video.extension, 'video'),
        sizeBytes: file.body.length,
        width: poster?.width ?? null,
        height: poster?.height ?? null,
        posterKey,
        durationSeconds: video.durationSeconds,
      },
    });
    return this.view(record);
  }

  /** Deletes the candidate's uploads they never shared (older than a day). */
  private async removeExpired(userId: string): Promise<void> {
    const before = new Date(Date.now() - RULES.uploadLifetimeMs);
    const old = await this.prisma.feedUpload.findMany({
      where: { ownerId: userId, createdAt: { lt: before } },
      select: { id: true, fileKey: true, posterKey: true },
    });
    if (old.length === 0) return;
    await this.prisma.feedUpload.deleteMany({ where: { id: { in: old.map((row) => row.id) } } });
    for (const row of old) {
      await this.storage.deletePrivateObjectSafely(row.fileKey);
      if (row.posterKey) await this.storage.deletePrivateObjectSafely(row.posterKey);
    }
    this.logger.debug(`Deleted ${old.length} unused feed uploads`);
  }

  private async view(record: {
    id: string;
    kind: 'PHOTO' | 'VIDEO';
    fileKey: string;
    contentType: string;
    posterKey: string | null;
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
    sizeBytes: number;
  }): Promise<FeedUploadView> {
    const now = new Date();
    const [url, posterUrl] = await Promise.all([
      this.context.fileUrl(record.fileKey, record.contentType, now),
      record.posterKey
        ? this.context.fileUrl(record.posterKey, posterContentType(record.posterKey), now)
        : Promise.resolve(null),
    ]);
    return {
      id: record.id,
      kind: record.kind === 'VIDEO' ? 'video' : 'photo',
      url,
      posterUrl,
      width: record.width,
      height: record.height,
      durationSeconds: record.durationSeconds,
      sizeBytes: record.sizeBytes,
    };
  }
}
