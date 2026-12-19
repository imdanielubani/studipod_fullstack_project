import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { FEED_STORY_RULES as RULES } from './feed.constants';

/**
 * Stories the sweep deletes: run out and with no reports waiting, or run out longer ago than
 * admin Feed keeps reported ones.
 */
export function sweepableStories(now: Date, keepReportedMs: number): Prisma.FeedStoryWhereInput {
  return {
    expiresAt: { lte: now },
    OR: [
      { reports: { none: { resolvedAt: null } } },
      { expiresAt: { lte: new Date(now.getTime() - keepReportedMs) } },
    ],
  };
}

/**
 * Hourly in the worker: deletes stories that ran out, with their photo or video in the
 * private bucket, who saw them and their reports. A story with reports waiting is kept for
 * admin Feed up to 7 days longer (nobody else can see it).
 */
@Injectable()
export class FeedStorySweeper {
  private readonly logger = new Logger(FeedStorySweeper.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async sweep(now: Date = new Date()): Promise<{ deleted: number }> {
    let deleted = 0;
    for (;;) {
      const rows = await this.prisma.feedStory.findMany({
        where: sweepableStories(now, RULES.reportedKeepMs),
        orderBy: { expiresAt: 'asc' },
        take: RULES.sweepBatch,
        select: { id: true, fileKey: true, posterKey: true },
      });
      if (rows.length === 0) break;
      await this.prisma.feedStory.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
      for (const row of rows) {
        await this.storage.deletePrivateObjectSafely(row.fileKey);
        if (row.posterKey) await this.storage.deletePrivateObjectSafely(row.posterKey);
      }
      deleted += rows.length;
      if (rows.length < RULES.sweepBatch) break;
    }
    if (deleted > 0) this.logger.log(`Deleted ${deleted} stories that ran out`);
    return { deleted };
  }
}
