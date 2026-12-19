import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { Job } from 'bullmq';
import { storageConfig } from '../../config/storage.config';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  buildStoredFastStart,
  fastStartKey,
  planStoredFastStart,
} from '../../modules/file-storage/feed-video-fast-start';
import {
  FEED_MEDIA_JOBS,
  REPLACED_GRACE_MS,
  type FastStartJob,
  type RemoveReplacedJob,
} from '../jobs/feed-media-jobs';
import { FeedMediaProducer } from '../producers/feed-media.producer';

export type FastStartOutcome = 'missing' | 'ready' | 'unsupported' | 'unused' | 'rewritten';

/**
 * Feed video work in the worker.
 *
 * Fast start: a video that still has its index (`moov`) after the media (an old browser, the
 * upload through the API, or a direct upload that couldn't be converted on the device) is
 * rewritten without re-encoding, so browsers start playing it from the first bytes.
 *
 * The rewrite goes to a new key next to the old one, then every record that holds the old
 * key (the upload, a post's media, a reel, a story) is pointed at the new one in a single
 * transaction. Links already given out keep working: the old copy is deleted only after
 * every link to it has expired (two signing windows and a minute). A record that took the
 * old key during the swap (a share racing the job) is moved over before that deletion.
 */
@Injectable()
export class FeedMediaProcessor {
  private readonly logger = new Logger(FeedMediaProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly producer: FeedMediaProducer,
    @Inject(storageConfig.KEY) private readonly settings: ConfigType<typeof storageConfig>,
  ) {}

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case FEED_MEDIA_JOBS.fastStart:
        return this.fastStart(job.data as FastStartJob);
      case FEED_MEDIA_JOBS.removeReplaced:
        return this.removeReplaced(job.data as RemoveReplacedJob);
      default:
        this.logger.warn(`Unknown feed media job "${job.name}"`);
        return null;
    }
  }

  async fastStart(job: FastStartJob): Promise<FastStartOutcome> {
    if (!this.storage.isPrivateConfigured()) return 'missing';
    const stored = await this.storage.headPrivateObject(job.fileKey);
    if (!stored) return 'missing';
    const read = (start: number, end: number) =>
      this.storage.readPrivateObjectRange(job.fileKey, start, end);
    const plan = await planStoredFastStart(stored.sizeBytes, read);
    if (plan.kind !== 'rewrite') return plan.kind;
    const body = await buildStoredFastStart(plan, read);
    const newKey = fastStartKey(job.fileKey);
    await this.storage.putPrivateObject({
      key: newKey,
      body,
      contentType: stored.contentType ?? 'video/mp4',
    });
    const moved = await this.repoint(job.ownerId, job.fileKey, newKey);
    if (moved === 0) {
      // Deleted (or never kept) while it was rewritten: nothing uses either copy.
      await this.storage.deletePrivateObjectSafely(newKey);
      return 'unused';
    }
    await this.producer.removeReplaced(
      { ownerId: job.ownerId, oldKey: job.fileKey, newKey, round: 1 },
      this.replacedGraceMs(),
    );
    this.logger.log(`Fast started ${job.fileKey} (${stored.sizeBytes} bytes)`);
    return 'rewritten';
  }

  /**
   * Deletes the replaced copy, unless a record still pointed at it: that record is moved to
   * the new copy and the deletion waits another round, as its links may be in use.
   */
  async removeReplaced(job: RemoveReplacedJob): Promise<'deleted' | 'waiting'> {
    const moved = await this.repoint(job.ownerId, job.oldKey, job.newKey);
    if (moved > 0) {
      await this.producer.removeReplaced({ ...job, round: job.round + 1 }, this.replacedGraceMs());
      return 'waiting';
    }
    await this.storage.deletePrivateObjectSafely(job.oldKey);
    // Its post or upload was deleted in the meantime with only the old key: nothing is left
    // to use the new copy either.
    if ((await this.references(job.ownerId, job.newKey)) === 0) {
      await this.storage.deletePrivateObjectSafely(job.newKey);
    }
    return 'deleted';
  }

  /** Two signing windows (how long a given-out link works) and a minute. */
  private replacedGraceMs(): number {
    return this.settings.signedUrlTtlSeconds * 2 * 1000 + REPLACED_GRACE_MS;
  }

  /** Points every record of `ownerId` holding `from` at `to`, in one transaction. */
  private async repoint(ownerId: string, from: string, to: string): Promise<number> {
    const results = await this.prisma.$transaction([
      this.prisma.feedUpload.updateMany({
        where: { ownerId, fileKey: from },
        data: { fileKey: to },
      }),
      this.prisma.feedPhoto.updateMany({
        where: { fileKey: from, post: { authorId: ownerId } },
        data: { fileKey: to },
      }),
      this.prisma.feedPost.updateMany({
        where: { authorId: ownerId, videoKey: from },
        data: { videoKey: to },
      }),
      this.prisma.feedStory.updateMany({
        where: { ownerId, fileKey: from },
        data: { fileKey: to },
      }),
    ]);
    return results.reduce((sum, result) => sum + result.count, 0);
  }

  private async references(ownerId: string, key: string): Promise<number> {
    const counts = await Promise.all([
      this.prisma.feedUpload.count({ where: { ownerId, fileKey: key } }),
      this.prisma.feedPhoto.count({ where: { fileKey: key, post: { authorId: ownerId } } }),
      this.prisma.feedPost.count({ where: { authorId: ownerId, videoKey: key } }),
      this.prisma.feedStory.count({ where: { ownerId, fileKey: key } }),
    ]);
    return counts.reduce((sum, count) => sum + count, 0);
  }
}
