import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { posterContentType } from '../../modules/file-storage/feed-media';
import { fullName } from '../../modules/matching/matching-pool.service';
import { ACCENTED, UNACCENTED } from '../../shared/helpers/search-text';
import { FeedContextService, type FeedViewer } from '../feed/feed-context.service';
import { notDismissedBy, visibleTo } from '../feed/feed-where';
import { initialsOf } from '../partners/partner-views';
import { likeContains } from './search-match';
import { captionSnippet, postRank } from './search-posts.rules';
import type { RankedItem, SearchRequest } from './search.types';

const POST_FIELDS = {
  id: true,
  kind: true,
  text: true,
  authorId: true,
  createdAt: true,
  publishedAt: true,
  posterKey: true,
  author: { select: { firstName: true, lastName: true, photoKey: true } },
  photos: {
    where: { status: { not: 'REMOVED' } },
    orderBy: { position: 'asc' },
    take: 1,
    select: { kind: true, fileKey: true, posterKey: true, contentType: true },
  },
} as const satisfies Prisma.FeedPostSelect;

type PostRow = Prisma.FeedPostGetPayload<{ select: typeof POST_FIELDS }>;

/**
 * Posts and reels in Search, by caption or the author's full name (accents ignored, every
 * word somewhere in the two). Only what the searcher could open: the Feed's own rules
 * (`visibleTo`: their own, or live items shared with everyone, with them as a study partner,
 * or with an exam in their My exams, from an active account not blocked either way) and its
 * filters (`notDismissedBy`: not from people they muted or unfollowed, not items they hid).
 * Only live items: never anything hidden or removed by StudiPod, their own included.
 * There is no 24-hour limit: posts leave Feed and Reels after a day but stay on profiles,
 * where the searcher could still open them. Newest first within each match rank.
 */
@Injectable()
export class SearchPostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly storage: ObjectStorage,
  ) {}

  async search(request: SearchRequest): Promise<RankedItem[]> {
    const viewer = await this.context.viewer(request.userId);
    const ids = await this.matchingIds(viewer, request);
    if (ids.length === 0) return [];
    // The Feed's own rules decide, whatever the query above narrowed to.
    const rows = await this.prisma.feedPost.findMany({
      where: {
        AND: [{ id: { in: ids } }, { status: 'LIVE' }, visibleTo(viewer), notDismissedBy(viewer)],
      },
      select: POST_FIELDS,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = ids.flatMap((id) => byId.get(id) ?? []);
    const now = new Date();
    const ranked = ordered.flatMap((row) => {
      const rank = postRank(row, request.query);
      return rank === null ? [] : [{ row, rank }];
    });
    return Promise.all(
      ranked.map(async ({ row, rank }) => ({ rank, item: await this.item(row, request, now) })),
    );
  }

  /**
   * Ids of live posts whose caption and author's name hold every word, newest first, that
   * the Feed's rules let the viewer see (the same rules as `visibleTo` and `notDismissedBy`,
   * in SQL so that hidden items never take places in the scan).
   */
  private async matchingIds(viewer: FeedViewer, request: SearchRequest): Promise<string[]> {
    const patterns = request.words.map(likeContains);
    const hiddenAuthors = [...viewer.blockedIds, ...viewer.mutedIds, ...viewer.unfollowedIds];
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id
      FROM feed_posts p
      JOIN users u ON u.id = p.author_id
      WHERE p.status = 'LIVE'
        AND translate(lower(p.text || ' ' || u.first_name || ' ' || u.last_name), ${ACCENTED}, ${UNACCENTED})
          LIKE ALL (${patterns}::text[])
        AND (
          p.author_id = ${viewer.id}::uuid
          OR (
            u.status = 'ACTIVE'
            AND p.author_id <> ALL (${hiddenAuthors}::uuid[])
            AND (
              p.audience = 'EVERYONE'
              OR (p.audience = 'PARTNERS' AND p.author_id = ANY (${[...viewer.partnerIds]}::uuid[]))
              OR (p.audience = 'EXAM' AND EXISTS (
                SELECT 1 FROM feed_post_exams e
                WHERE e.post_id = p.id AND e.exam_id = ANY (${[...viewer.examIds]}::text[])
              ))
            )
          )
        )
        AND NOT EXISTS (
          SELECT 1 FROM feed_dismissals d WHERE d.post_id = p.id AND d.user_id = ${viewer.id}::uuid
        )
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ${request.scanLimit}`;
    return rows.map((row) => row.id);
  }

  private async item(row: PostRow, request: SearchRequest, now: Date): Promise<RankedItem['item']> {
    return {
      id: row.id,
      title: captionSnippet(row.text, request.words),
      subtitle: fullName(row.author),
      initials: initialsOf(row.author),
      photoUrl: this.storage.publicUrlOrNull(row.author.photoKey),
      thumbnailUrl: await this.thumbnail(row, now),
      createdAt: (row.publishedAt ?? row.createdAt).toISOString(),
      kind: row.kind === 'REEL' ? 'reel' : 'post',
      authorId: row.authorId,
    };
  }

  /** A reel's cover, or a post's first photo (a video's cover); null without one. */
  private thumbnail(row: PostRow, now: Date): Promise<string | null> {
    if (row.kind === 'REEL') {
      return row.posterKey
        ? this.context.fileUrl(row.posterKey, posterContentType(row.posterKey), now)
        : Promise.resolve(null);
    }
    const first = row.photos[0];
    if (!first) return Promise.resolve(null);
    if (first.kind === 'VIDEO') {
      return first.posterKey
        ? this.context.fileUrl(first.posterKey, posterContentType(first.posterKey), now)
        : Promise.resolve(null);
    }
    return this.context.fileUrl(first.fileKey, first.contentType ?? 'image/jpeg', now);
  }
}
