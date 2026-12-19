import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { PERSON_SELECT, UNKNOWN_PERSON, personView, type FeedPersonView } from './admin-feed-views';

/**
 * Candidates as admin Feed shows them: name, masked email, main exam, profession, when they
 * joined, how many posts and reels they shared and how many reports their things got. Loaded
 * for a whole page at once.
 */
@Injectable()
export class AdminFeedPeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  async load(ids: Iterable<string>): Promise<Map<string, FeedPersonView>> {
    const unique = [...new Set(ids)].filter((id) => id.length > 0);
    const people = new Map<string, FeedPersonView>();
    if (unique.length === 0) return people;
    const [records, posts, reports, catalogue] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: unique } }, select: PERSON_SELECT }),
      this.prisma.feedPost.groupBy({
        by: ['authorId'],
        where: { authorId: { in: unique } },
        _count: { _all: true },
      }),
      this.reportCounts(unique),
      this.catalogue.snapshot(),
    ]);
    const postCounts = new Map(posts.map((row) => [row.authorId, row._count._all]));
    for (const record of records) {
      people.set(
        record.id,
        personView(
          record,
          { posts: postCounts.get(record.id) ?? 0, reports: reports.get(record.id) ?? 0 },
          catalogue,
          (key) => this.storage.publicUrlOrNull(key),
        ),
      );
    }
    return people;
  }

  async one(id: string): Promise<FeedPersonView> {
    return (await this.load([id])).get(id) ?? UNKNOWN_PERSON;
  }

  /** Reports on each person's posts, reels, comments, photos, collections and stories. */
  private async reportCounts(ids: readonly string[]): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ author_id: string; total: number }[]>`
      SELECT author_id, count(*)::int AS total FROM (
        SELECT p.author_id FROM feed_reports r JOIN feed_posts p ON p.id = r.post_id
          WHERE p.author_id = ANY(${[...ids]}::uuid[])
        UNION ALL
        SELECT c.author_id FROM feed_reports r JOIN feed_comments c ON c.id = r.comment_id
          WHERE c.author_id = ANY(${[...ids]}::uuid[])
        UNION ALL
        SELECT p.author_id FROM feed_reports r
          JOIN feed_photos ph ON ph.id = r.photo_id
          JOIN feed_posts p ON p.id = ph.post_id
          WHERE p.author_id = ANY(${[...ids]}::uuid[])
        UNION ALL
        SELECT fc.owner_id AS author_id FROM feed_reports r
          JOIN feed_collections fc ON fc.id = r.collection_id
          WHERE fc.owner_id = ANY(${[...ids]}::uuid[])
        UNION ALL
        SELECT fs.owner_id AS author_id FROM feed_reports r
          JOIN feed_stories fs ON fs.id = r.story_id
          WHERE fs.owner_id = ANY(${[...ids]}::uuid[])
      ) AS reported
      GROUP BY author_id`;
    return new Map(rows.map((row) => [row.author_id, row.total]));
  }
}
