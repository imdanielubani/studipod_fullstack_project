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
  type ProcessedFeedPhoto,
} from '../../modules/file-storage/feed-media';
import { fastStartBuffer } from '../../modules/file-storage/feed-video-fast-start';
import { probeFeedVideo } from '../../modules/file-storage/feed-video-probe';
import { FeedMediaProducer } from '../../queues/producers/feed-media.producer';
import { FeedContextService } from './feed-context.service';
import {
  fileMissing,
  filesUnavailable,
  fileTooLarge,
  fileUnsupported,
  tooManyUploads,
  uploadNotFound,
  videoTooLong,
} from './feed.errors';
import { FeedPostingService } from './feed-posting.service';

const TOO_LARGE = 'FST_REQ_FILE_TOO_LARGE';

/** The key extension for a video type the browser may send straight to storage. */
function directExtension(contentType: string): string | null {
  const types: Readonly<Record<string, string>> = RULES.directVideoTypes;
  return Object.hasOwn(types, contentType) ? (types[contentType] ?? null) : null;
}

/** A video's cover still, checked and resized; null without one. Throws when it isn't a photo. */
async function processPoster(body: Buffer | null): Promise<ProcessedFeedPhoto | null> {
  if (!body) return null;
  const poster =
    body.length <= RULES.posterMaxBytes ? await processFeedPhoto(body, RULES.posterMaxSide) : null;
  if (!poster) throw fileUnsupported();
  return poster;
}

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

/** A presigned PUT link the browser sends a video straight to storage with. */
export interface FeedDirectUploadView {
  readonly id: string;
  readonly uploadUrl: string;
  readonly contentType: string;
  readonly expiresAt: string;
}

export interface StartDirectUploadInput {
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly fileName?: string;
}

interface PendingDirectUpload {
  readonly id: string;
  readonly fileKey: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly fileName: string;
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
 * Reads the body of finishing a direct upload: nothing, or a multipart body with only the
 * cover still in `poster`. A larger still, or any other part, makes it broken. Never throws.
 */
async function readPosterPart(request: FastifyRequest): Promise<{
  readonly poster: Buffer | null;
  readonly broken: boolean;
  readonly tooLarge: boolean;
}> {
  if (!request.isMultipart()) return { poster: null, broken: false, tooLarge: false };
  let poster: Buffer | null = null;
  let broken = false;
  try {
    const parts = request.parts({
      limits: { fileSize: RULES.posterMaxBytes, files: 1, fields: 0, parts: 1 },
    });
    for await (const part of parts) {
      if (part.type === 'file' && part.fieldname === 'poster' && !poster) {
        poster = await part.toBuffer();
      } else {
        broken = true;
        if (part.type === 'file') part.file.resume();
      }
    }
  } catch (error: unknown) {
    return { poster: null, broken: true, tooLarge: errorCode(error) === TOO_LARGE };
  }
  return { poster, broken, tooLarge: false };
}

/**
 * Photos and videos added in the composer. Each is uploaded on its own (so the webapp shows
 * real progress), checked from its contents, and kept in the private bucket. Sharing the
 * post uses them; anything not shared within a day is deleted.
 *
 * Videos are kept "fast start" (the movie index before the media) so they play from the
 * first bytes: one sent through the API is reordered before it is saved; one sent straight
 * to storage is reordered by the worker after it is finished (FeedMediaProcessor).
 */
@Injectable()
export class FeedUploadsService {
  private readonly logger = new Logger(FeedUploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly context: FeedContextService,
    private readonly posting: FeedPostingService,
    private readonly media: FeedMediaProducer,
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
    const poster = await processPoster(posterBody);
    const id = randomUUID();
    const key = `feed/${userId}/${id}.${video.extension}`;
    // Same size and frames; only the order of the boxes changes.
    const body = await fastStartBuffer(file.body);
    await this.storage.putPrivateObject({
      key,
      body,
      contentType: video.contentType,
    });
    const posterKey = await this.savePoster(`feed/${userId}/${id}`, poster);
    const record = await this.prisma.feedUpload.create({
      data: {
        ownerId: userId,
        kind: 'VIDEO',
        fileKey: key,
        contentType: video.contentType,
        fileName: feedFileName(file.fileName, video.extension, 'video'),
        sizeBytes: body.length,
        width: poster?.width ?? null,
        height: poster?.height ?? null,
        posterKey,
        durationSeconds: video.durationSeconds,
      },
    });
    return this.view(record);
  }

  /**
   * Starts a video the browser sends straight to storage: checks the candidate can post and
   * the declared type and size, then returns a presigned PUT link bound to exactly that type
   * and size. Nothing is in the feed until completeDirect checks the file.
   */
  async startDirect(userId: string, input: StartDirectUploadInput): Promise<FeedDirectUploadView> {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    const now = new Date();
    await this.posting.requireCanPost(userId, now);
    const extension = directExtension(input.contentType);
    if (!extension) throw fileUnsupported();
    if (input.sizeBytes > RULES.videoMaxBytes) throw fileTooLarge(RULES.videoMaxBytes);
    await this.removeExpired(userId);
    const open = await this.prisma.feedDirectUpload.count({ where: { ownerId: userId } });
    if (open >= RULES.directUploadMaxOpen) throw tooManyUploads();
    const fileKey = `feed/${userId}/${randomUUID()}.${extension}`;
    const record = await this.prisma.feedDirectUpload.create({
      data: {
        ownerId: userId,
        fileKey,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        fileName: feedFileName(input.fileName, extension, 'video'),
      },
    });
    const link = await this.storage.signedPrivateUploadUrl(
      { key: fileKey, contentType: input.contentType, sizeBytes: input.sizeBytes },
      RULES.directUploadLinkSeconds,
      now,
    );
    return {
      id: record.id,
      uploadUrl: link.url,
      contentType: input.contentType,
      expiresAt: link.expiresAt.toISOString(),
    };
  }

  /**
   * Finishes a direct upload once the browser's PUT is done: the file must be in storage
   * with the declared size and type, and pass the same video checks as POST /feed/uploads
   * (read with a few small ranged reads, not downloaded). A file that fails is deleted. The
   * result is the same upload POST /feed/uploads returns.
   */
  async completeDirect(
    userId: string,
    id: string,
    request: FastifyRequest,
  ): Promise<FeedUploadView> {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
    await this.posting.requireCanPost(userId, new Date());
    const body = await readPosterPart(request);
    if (body.tooLarge) throw fileUnsupported();
    if (body.broken) throw fileMissing();
    const pending = await this.prisma.feedDirectUpload.findFirst({
      where: {
        id,
        ownerId: userId,
        createdAt: { gte: new Date(Date.now() - RULES.directUploadLifetimeMs) },
      },
    });
    if (!pending) throw uploadNotFound();
    const video = await this.checkStoredVideo(pending);
    const poster = await processPoster(body.poster);
    const base = pending.fileKey.replace(/\.[^./]+$/, '');
    const posterKey = await this.savePoster(base, poster);
    try {
      const record = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.feedDirectUpload.deleteMany({ where: { id: pending.id } });
        if (claimed.count !== 1) throw uploadNotFound();
        return tx.feedUpload.create({
          data: {
            ownerId: userId,
            kind: 'VIDEO',
            fileKey: pending.fileKey,
            contentType: video.contentType,
            fileName: feedFileName(pending.fileName, video.extension, 'video'),
            sizeBytes: pending.sizeBytes,
            width: poster?.width ?? null,
            height: poster?.height ?? null,
            posterKey,
            durationSeconds: video.durationSeconds,
          },
        });
      });
      const view = await this.view(record);
      // Phones put the movie index last; the worker moves it to the front.
      await this.media.fastStart({ ownerId: userId, fileKey: record.fileKey });
      return view;
    } catch (error: unknown) {
      if (posterKey) await this.storage.deletePrivateObjectSafely(posterKey);
      throw error;
    }
  }

  /** The stored file of a direct upload, checked; a file that fails is deleted with it. */
  private async checkStoredVideo(
    pending: PendingDirectUpload,
  ): Promise<NonNullable<ReturnType<typeof checkFeedVideo>>> {
    const stored = await this.storage.headPrivateObject(pending.fileKey);
    // Not there yet: the PUT failed or is still going. Kept so it can still be finished.
    if (!stored) throw uploadNotFound();
    let failure: Error | null = null;
    let video: Awaited<ReturnType<typeof probeFeedVideo>> = null;
    if (stored.sizeBytes > RULES.videoMaxBytes) failure = fileTooLarge(RULES.videoMaxBytes);
    else if (stored.sizeBytes !== pending.sizeBytes || stored.contentType !== pending.contentType)
      failure = fileUnsupported();
    else {
      video = await probeFeedVideo(stored.sizeBytes, (start, end) =>
        this.storage.readPrivateObjectRange(pending.fileKey, start, end),
      );
      if (!video) failure = fileUnsupported();
      else if (video.durationSeconds !== null && video.durationSeconds > RULES.postVideoMaxSeconds)
        failure = videoTooLong(RULES.postVideoMaxSeconds);
    }
    if (failure || !video) {
      await this.discardDirect(pending);
      throw failure ?? fileUnsupported();
    }
    return video;
  }

  private async discardDirect(pending: PendingDirectUpload): Promise<void> {
    await this.prisma.feedDirectUpload.deleteMany({ where: { id: pending.id } });
    await this.storage.deletePrivateObjectSafely(pending.fileKey);
  }

  /** Saves a video's cover still next to it (`<base>-cover.<ext>`); its key, or null. */
  private async savePoster(
    base: string,
    poster: ProcessedFeedPhoto | null,
  ): Promise<string | null> {
    if (!poster) return null;
    const key = `${base}-cover.${poster.extension}`;
    await this.storage.putPrivateObject({
      key,
      body: poster.body,
      contentType: poster.contentType,
    });
    return key;
  }

  /**
   * Deletes the candidate's uploads they never shared (older than a day), and direct
   * uploads they never finished (older than a couple of hours) with whatever reached storage.
   */
  private async removeExpired(userId: string): Promise<void> {
    const now = Date.now();
    const old = await this.prisma.feedUpload.findMany({
      where: { ownerId: userId, createdAt: { lt: new Date(now - RULES.uploadLifetimeMs) } },
      select: { id: true, fileKey: true, posterKey: true },
    });
    const unfinished = await this.prisma.feedDirectUpload.findMany({
      where: { ownerId: userId, createdAt: { lt: new Date(now - RULES.directUploadLifetimeMs) } },
      select: { id: true, fileKey: true },
    });
    if (old.length > 0) {
      await this.prisma.feedUpload.deleteMany({ where: { id: { in: old.map((row) => row.id) } } });
    }
    if (unfinished.length > 0) {
      await this.prisma.feedDirectUpload.deleteMany({
        where: { id: { in: unfinished.map((row) => row.id) } },
      });
    }
    const keys = [
      ...old.flatMap((row) => (row.posterKey ? [row.fileKey, row.posterKey] : [row.fileKey])),
      ...unfinished.map((row) => row.fileKey),
    ];
    for (const key of keys) await this.storage.deletePrivateObjectSafely(key);
    if (keys.length > 0) {
      this.logger.debug(
        `Deleted ${old.length} unused feed uploads and ${unfinished.length} unfinished direct uploads`,
      );
    }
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
