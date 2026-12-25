import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma, ResourceFileType } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  cleanFileName,
  contentTypeFits,
  detectFile,
  fileTypeFromName,
  matchesFileType,
} from './resource-file';
import {
  FILE_TYPE_CONTENT_TYPES,
  FILE_TYPE_TO_DB,
  RESOURCE_RULES as RULES,
  type ResourceFileTypeName,
} from './resources.constants';
import {
  fileTooLarge,
  fileUnsupported,
  filesUnavailable,
  tooManyUploads,
  uploadNotFound,
} from './resources.errors';

/** Who is sending the file: a candidate or an administrator. */
export type UploadOwner =
  | { readonly kind: 'candidate'; readonly id: string }
  | { readonly kind: 'admin'; readonly id: string };

export interface StartResourceUploadInput {
  readonly fileName: string;
  readonly sizeBytes: number;
  /** What the browser says the file is; may be empty. */
  readonly contentType?: string;
}

/** A presigned PUT link the browser sends the file straight to storage with. */
export interface ResourceUploadView {
  readonly id: string;
  readonly uploadUrl: string;
  /** Send the PUT with exactly this Content-Type. */
  readonly contentType: string;
  readonly fileType: ResourceFileTypeName;
  readonly sizeBytes: number;
  readonly expiresAt: string;
}

/** A finished upload whose bytes were checked, ready to become a resource. */
export interface CheckedUpload {
  readonly id: string;
  readonly fileKey: string;
  readonly fileType: ResourceFileType;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly fileName: string;
}

const DB_TO_NAME = Object.fromEntries(
  Object.entries(FILE_TYPE_TO_DB).map(([name, db]) => [db, name]),
) as Record<ResourceFileType, ResourceFileTypeName>;

export const fileTypeName = (type: ResourceFileType): ResourceFileTypeName => DB_TO_NAME[type];

function ownerWhere(owner: UploadOwner): Prisma.ResourceUploadWhereInput {
  return owner.kind === 'candidate' ? { ownerId: owner.id } : { adminId: owner.id };
}

/**
 * Resource files go straight from the browser to the private bucket with a presigned PUT,
 * like feed videos: start declares the name and exact size, the link is bound to that
 * type and size, and check reads the stored file's first and last bytes (never the whole
 * file) to confirm it really is a PDF, Word or PowerPoint file. A file that fails is
 * deleted with its upload. Unfinished uploads are deleted after a few hours.
 */
@Injectable()
export class ResourceUploadsService {
  private readonly logger = new Logger(ResourceUploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  requireStorage(): void {
    if (!this.storage.isPrivateConfigured()) throw filesUnavailable();
  }

  async start(owner: UploadOwner, input: StartResourceUploadInput): Promise<ResourceUploadView> {
    this.requireStorage();
    const type = fileTypeFromName(input.fileName);
    if (!type || !contentTypeFits(type, input.contentType ?? '')) throw fileUnsupported();
    if (input.sizeBytes > RULES.maxBytes) throw fileTooLarge();
    const now = new Date();
    await this.removeExpired(owner, now);
    const open = await this.prisma.resourceUpload.count({ where: ownerWhere(owner) });
    if (open >= RULES.maxOpenUploads) throw tooManyUploads();
    const contentType = FILE_TYPE_CONTENT_TYPES[type];
    const folder = owner.kind === 'candidate' ? `users/${owner.id}` : 'studipod';
    const fileKey = `resources/${folder}/${randomUUID()}.${type}`;
    const record = await this.prisma.resourceUpload.create({
      data: {
        ...(owner.kind === 'candidate' ? { ownerId: owner.id } : { adminId: owner.id }),
        fileKey,
        fileType: FILE_TYPE_TO_DB[type],
        contentType,
        sizeBytes: input.sizeBytes,
        fileName: cleanFileName(input.fileName, type),
      },
    });
    const link = await this.storage.signedPrivateUploadUrl(
      { key: fileKey, contentType, sizeBytes: input.sizeBytes },
      RULES.uploadLinkSeconds,
      now,
    );
    return {
      id: record.id,
      uploadUrl: link.url,
      contentType,
      fileType: type,
      sizeBytes: input.sizeBytes,
      expiresAt: link.expiresAt.toISOString(),
    };
  }

  /**
   * The owner's finished upload, its stored bytes checked. Not in storage yet keeps the
   * upload (the PUT may still be going); a wrong size, type or contents deletes it and the
   * object.
   */
  async check(owner: UploadOwner, id: string): Promise<CheckedUpload> {
    this.requireStorage();
    const pending = await this.prisma.resourceUpload.findFirst({
      where: {
        id,
        ...ownerWhere(owner),
        createdAt: { gte: new Date(Date.now() - RULES.uploadLifetimeMs) },
      },
    });
    if (!pending) throw uploadNotFound();
    const stored = await this.storage.headPrivateObject(pending.fileKey);
    if (!stored) throw uploadNotFound();
    let failure: Error | null = null;
    if (stored.sizeBytes > RULES.maxBytes) failure = fileTooLarge();
    else if (stored.sizeBytes !== pending.sizeBytes) failure = fileUnsupported();
    else {
      const detected = await detectFile(stored.sizeBytes, (start, end) =>
        this.storage.readPrivateObjectRange(pending.fileKey, start, end),
      );
      if (!matchesFileType(fileTypeName(pending.fileType), detected)) failure = fileUnsupported();
    }
    if (failure) {
      await this.discard(pending.id, pending.fileKey);
      throw failure;
    }
    return {
      id: pending.id,
      fileKey: pending.fileKey,
      fileType: pending.fileType,
      contentType: pending.contentType,
      sizeBytes: pending.sizeBytes,
      fileName: pending.fileName,
    };
  }

  /** Claims a checked upload inside the caller's transaction; false when it was used. */
  async claimIn(tx: Prisma.TransactionClient, uploadId: string): Promise<boolean> {
    const { count } = await tx.resourceUpload.deleteMany({ where: { id: uploadId } });
    return count === 1;
  }

  private async discard(id: string, fileKey: string): Promise<void> {
    await this.prisma.resourceUpload.deleteMany({ where: { id } });
    await this.storage.deletePrivateObjectSafely(fileKey);
  }

  /** The owner's uploads never finished in time, with whatever reached storage. */
  private async removeExpired(owner: UploadOwner, now: Date): Promise<void> {
    const old = await this.prisma.resourceUpload.findMany({
      where: {
        ...ownerWhere(owner),
        createdAt: { lt: new Date(now.getTime() - RULES.uploadLifetimeMs) },
      },
      select: { id: true, fileKey: true },
    });
    if (old.length === 0) return;
    await this.prisma.resourceUpload.deleteMany({
      where: { id: { in: old.map((row) => row.id) } },
    });
    for (const row of old) await this.storage.deletePrivateObjectSafely(row.fileKey);
    this.logger.debug(`Deleted ${old.length} unfinished resource uploads`);
  }
}
