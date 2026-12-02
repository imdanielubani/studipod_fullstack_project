import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import { ObjectStorage } from '../../../../integrations/cloudflare-r2/object-storage';
import { AuditLogService, AuditOutcome } from '../../../admin/audit-logs/audit-log.service';
import { processProfilePhoto, PROFILE_PHOTO_RULES } from '../../../file-storage/profile-photo';
import { readUploadedFile } from '../../../file-storage/read-uploaded-file';
import type { AuthenticatedAdministrator } from '../admin-session.service';
import { ADMIN_ACCOUNT_AUDIT, PROFILE_PHOTO_FIELD } from './admin-account.constants';
import {
  photoInvalid,
  photoMissing,
  photoStorageUnavailable,
  photoTooLarge,
} from './admin-account.errors';

const PHOTO_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** The object key of a new photo. A fresh name each time lets browsers cache it for good. */
export function photoKeyFor(administratorId: string): string {
  return `admins/${administratorId}/photo-${randomUUID()}.webp`;
}

/** My profile photo: upload (checked, cropped and re-encoded) and removal. */
@Injectable()
export class AdminPhotoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
  ) {}

  async upload(
    current: AuthenticatedAdministrator,
    request: FastifyRequest,
    context: RequestContext,
  ): Promise<void> {
    if (!this.storage.isConfigured()) throw photoStorageUnavailable();
    const upload = await this.readPhoto(request);
    const processed = await processProfilePhoto(upload);
    if (!processed.ok) {
      throw photoInvalid(processed.problem, PROFILE_PHOTO_RULES.minDimension);
    }

    const key = photoKeyFor(current.id);
    await this.storage.putPublicObject({
      key,
      body: processed.body,
      contentType: processed.contentType,
      cacheControl: PHOTO_CACHE_CONTROL,
    });
    let previous: string | null;
    try {
      previous = await this.replaceKey(current.id, key);
    } catch (error: unknown) {
      // Nothing points at the new object: remove it rather than leave it public.
      await this.storage.deletePublicObjectSafely(key);
      throw error;
    }
    if (previous) await this.storage.deletePublicObjectSafely(previous);

    await this.audit.record({
      action: ADMIN_ACCOUNT_AUDIT.photoUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: current.id,
      email: current.email,
      context,
    });
  }

  /** Removes the photo. Removing when there is none changes nothing. */
  async remove(current: AuthenticatedAdministrator, context: RequestContext): Promise<void> {
    const previous = await this.replaceKey(current.id, null);
    if (!previous) return;
    await this.storage.deletePublicObjectSafely(previous);
    await this.audit.record({
      action: ADMIN_ACCOUNT_AUDIT.photoRemoved,
      outcome: AuditOutcome.SUCCESS,
      administratorId: current.id,
      email: current.email,
      context,
    });
  }

  /**
   * Swaps the stored key and returns the one it replaced. The row is locked so
   * two uploads at once cannot both think they replaced the same photo.
   */
  private replaceKey(administratorId: string, key: string | null): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ photo_key: string | null }[]>`
        SELECT photo_key FROM administrators WHERE id = ${administratorId}::uuid FOR UPDATE`;
      await tx.administrator.update({ where: { id: administratorId }, data: { photoKey: key } });
      return row?.photo_key ?? null;
    });
  }

  /**
   * Reads exactly one file from the "photo" field, within the size limit. Every
   * part is read, so a second file or any other field is refused, not ignored.
   */
  private async readPhoto(request: FastifyRequest): Promise<Buffer> {
    const upload = await readUploadedFile(
      request,
      PROFILE_PHOTO_FIELD,
      PROFILE_PHOTO_RULES.maxBytes,
    );
    if (upload.kind === 'too-large') throw photoTooLarge(PROFILE_PHOTO_RULES.maxBytes);
    if (upload.kind === 'missing') throw photoMissing();
    return upload.body;
  }
}
