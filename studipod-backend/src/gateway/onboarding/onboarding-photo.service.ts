import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { processProfilePhoto, PROFILE_PHOTO_RULES } from '../../modules/file-storage/profile-photo';
import { readUploadedFile } from '../../modules/file-storage/read-uploaded-file';
import { CANDIDATE_PHOTO_FIELD } from './onboarding.constants';
import { photoTooLarge, photoTooSmall, photoUnsupported } from './onboarding.errors';

const PHOTO_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** The object key of a new photo; a fresh name each time lets browsers cache it for good. */
export function candidatePhotoKeyFor(userId: string): string {
  return `candidates/${userId}/photo-${randomUUID()}.webp`;
}

const photoMissing = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send one image file in the "photo" field of a multipart/form-data request.',
    details: [{ field: CANDIDATE_PHOTO_FIELD, issue: 'isRequired' }],
  });

const storageUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: COMMON_ERROR_CODES.serviceUnavailable,
    message: 'Photo uploads are not available right now.',
  });

/**
 * The candidate's profile photo (optional last onboarding step). Same processing as admin
 * photos: the type is read from the contents, the photo is turned upright, centre-cropped
 * to 512 px WebP and stripped of metadata (camera, GPS).
 */
@Injectable()
export class OnboardingPhotoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async upload(userId: string, request: FastifyRequest): Promise<void> {
    if (!this.storage.isConfigured()) throw storageUnavailable();
    const upload = await readUploadedFile(
      request,
      CANDIDATE_PHOTO_FIELD,
      PROFILE_PHOTO_RULES.maxBytes,
    );
    if (upload.kind === 'too-large') throw photoTooLarge(PROFILE_PHOTO_RULES.maxBytes);
    if (upload.kind === 'missing') throw photoMissing();

    const processed = await processProfilePhoto(upload.body);
    if (!processed.ok) {
      throw processed.problem === 'TOO_SMALL'
        ? photoTooSmall(PROFILE_PHOTO_RULES.minDimension)
        : photoUnsupported();
    }

    const key = candidatePhotoKeyFor(userId);
    await this.storage.putPublicObject({
      key,
      body: processed.body,
      contentType: processed.contentType,
      cacheControl: PHOTO_CACHE_CONTROL,
    });
    let previous: string | null;
    try {
      previous = await this.replaceKey(userId, key);
    } catch (error: unknown) {
      // Nothing points at the new object: remove it rather than leave it public.
      await this.storage.deletePublicObjectSafely(key);
      throw error;
    }
    if (previous) await this.storage.deletePublicObjectSafely(previous);
  }

  /**
   * Settings › Profile photo › Remove: the account goes back to initials everywhere and the
   * stored photo is deleted. Removing when there is none changes nothing. Works without
   * file storage too: the link is cleared either way.
   */
  async remove(userId: string): Promise<void> {
    const previous = await this.replaceKey(userId, null);
    if (previous) await this.storage.deletePublicObjectSafely(previous);
  }

  private replaceKey(userId: string, key: string | null): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ photo_key: string | null }[]>`
        SELECT photo_key FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (!row) return null;
      await tx.user.update({ where: { id: userId }, data: { photoKey: key } });
      return row.photo_key ?? null;
    });
  }
}
