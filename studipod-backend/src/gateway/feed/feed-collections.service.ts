import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type FeedCollection } from '../../database/prisma/generated/client';
import {
  COLLECTION_REPORT_REASONS,
  FEED_REPORT_REASONS,
  type FeedReportReason,
} from '../../modules/feed/feed.constants';
import { posterContentType } from '../../modules/file-storage/feed-media';
import { FeedContextService, type FeedViewer } from './feed-context.service';
import {
  collectionLimitReached,
  collectionNameTaken,
  collectionNotFound,
  coverFileOf,
  decodePositionCursor,
  encodePositionCursor,
  FEED_COLLECTION_RULES as RULES,
  normaliseTitle,
  notOwned,
  uniqueInOrder,
} from './feed-collections.rules';
import { FeedPresenterService } from './feed-presenter.service';
import { postInclude, type FeedPostView } from './feed-views';
import { visibleTo } from './feed-where';
import { feedNotAllowed, invalidField, personNotFound } from './feed.errors';

export interface FeedCollectionCoverView {
  readonly kind: 'photo' | 'video';
  /** Signed, short-lived; null when files can't be shown. */
  readonly url: string | null;
  /** Videos: the cover still. */
  readonly posterUrl: string | null;
}

export interface FeedCollectionView {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly isMine: boolean;
  /** Posts and reels in it that the viewer may see. */
  readonly postCount: number;
  /** Those posts' ids, in the collection's order. */
  readonly postIds: readonly string[];
  /** The first of those posts' first photo or video; null without one. */
  readonly cover: FeedCollectionCoverView | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeedCollectionListView {
  readonly items: readonly FeedCollectionView[];
}

export interface FeedCollectionPageView {
  readonly collection: FeedCollectionView;
  readonly items: readonly FeedPostView[];
  readonly nextCursor: string | null;
}

export interface CollectionChanges {
  readonly title?: string;
  readonly postIds?: readonly string[];
}

type CollectionRow = FeedCollection;

/** Removed by an administrator: nobody sees it, not even its owner, until it is restored. */
const LIVE = { status: 'LIVE' } as const satisfies Prisma.FeedCollectionWhereInput;

const NOT_REMOVED = { status: { not: 'REMOVED' } } as const satisfies Prisma.FeedPostWhereInput;

const COVER_SELECT = {
  id: true,
  kind: true,
  videoKey: true,
  videoContentType: true,
  posterKey: true,
  photos: {
    where: { status: { not: 'REMOVED' } },
    orderBy: { position: 'asc' },
    take: 1,
    select: { kind: true, fileKey: true, contentType: true, posterKey: true },
  },
} as const satisfies Prisma.FeedPostSelect;

/**
 * Profile collections: named sets of the candidate's own posts and reels. Everyone sees only
 * the posts in them they may see on that profile; a collection with none of those shows only
 * to its owner. Collections show at once; one an administrator removed (after reports) shows
 * to nobody.
 */
@Injectable()
export class FeedCollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly presenter: FeedPresenterService,
    private readonly alerts: AdminAlerts,
  ) {}

  /** A person's collections, oldest first, as the viewer sees them. */
  async list(userId: string, ownerId: string): Promise<FeedCollectionListView> {
    const viewer = await this.context.viewer(userId);
    await this.assertProfileVisible(viewer, ownerId);
    const rows = await this.prisma.feedCollection.findMany({
      where: { ownerId, ...LIVE },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const views = await this.views(viewer, rows);
    return { items: views.filter((view) => view.isMine || view.postCount > 0) };
  }

  /** One collection with a page of its posts, in the owner's order. */
  async get(
    userId: string,
    collectionId: string,
    cursor: string | undefined,
  ): Promise<FeedCollectionPageView> {
    const viewer = await this.context.viewer(userId);
    const row = await this.visibleCollection(viewer, collectionId);
    const [collection] = await this.views(viewer, [row]);
    if (!collection || (!collection.isMine && collection.postCount === 0)) {
      throw collectionNotFound();
    }
    const after = this.position(cursor);
    const ids = collection.postIds.slice(after, after + RULES.pageSize);
    const records = await this.prisma.feedPost.findMany({
      where: { id: { in: ids } },
      include: postInclude(viewer.id),
    });
    const byId = new Map(records.map((record) => [record.id, record]));
    const ordered = ids.flatMap((id) => {
      const record = byId.get(id);
      return record ? [record] : [];
    });
    const items = await this.presenter.posts(viewer, ordered, { withComments: false });
    const end = after + ids.length;
    return {
      collection,
      items,
      nextCursor: end < collection.postIds.length ? encodePositionCursor(end) : null,
    };
  }

  async create(
    userId: string,
    input: { readonly title: string; readonly postIds: readonly string[] },
  ): Promise<FeedCollectionView> {
    const title = normaliseTitle(input.title);
    const postIds = uniqueInOrder(input.postIds);
    const count = await this.prisma.feedCollection.count({ where: { ownerId: userId, ...LIVE } });
    if (count >= RULES.maxCollections) throw collectionLimitReached();
    await this.assertTitleFree(userId, title);
    await this.assertOwnPosts(userId, postIds);
    const row = await this.saving(() =>
      this.prisma.feedCollection.create({
        data: {
          ownerId: userId,
          title,
          posts: { create: postIds.map((postId, index) => ({ postId, position: index + 1 })) },
        },
      }),
    );
    return this.viewOf(userId, row);
  }

  /** Renames it and, when `postIds` is given, replaces its posts with them in that order. */
  async update(
    userId: string,
    collectionId: string,
    changes: CollectionChanges,
  ): Promise<FeedCollectionView> {
    const existing = await this.owned(userId, collectionId);
    const title = changes.title === undefined ? undefined : normaliseTitle(changes.title);
    if (title !== undefined && title.toLowerCase() !== existing.title.toLowerCase()) {
      await this.assertTitleFree(userId, title, collectionId);
    }
    const postIds = changes.postIds === undefined ? undefined : uniqueInOrder(changes.postIds);
    if (postIds) await this.assertOwnPosts(userId, postIds);
    const row = await this.saving(() =>
      this.prisma.$transaction(async (tx) => {
        if (postIds) await this.replacePosts(tx, collectionId, postIds);
        return tx.feedCollection.update({
          where: { id: collectionId },
          data: { ...(title === undefined ? {} : { title }), updatedAt: new Date() },
        });
      }),
    );
    return this.viewOf(userId, row);
  }

  async remove(userId: string, collectionId: string): Promise<void> {
    await this.owned(userId, collectionId);
    await this.prisma.feedCollection.delete({ where: { id: collectionId } });
  }

  /**
   * Reports someone else's collection, for its title, to admin Feed. Only one the candidate
   * can open; reporting it again keeps the first report. The owner is never told who.
   */
  async report(
    userId: string,
    collectionId: string,
    reason: FeedReportReason,
    note: string | undefined,
  ): Promise<void> {
    if (!(COLLECTION_REPORT_REASONS as readonly string[]).includes(reason)) {
      throw invalidField('reason', 'isIn', 'Choose a reason that fits a collection.');
    }
    const viewer = await this.context.viewer(userId);
    const row = await this.visibleCollection(viewer, collectionId);
    if (row.ownerId === userId) throw feedNotAllowed('You can’t report your own collection.');
    const shown = await this.prisma.feedCollectionPost.count({
      where: { collectionId, post: { AND: [visibleTo(viewer), NOT_REMOVED] } },
    });
    if (shown === 0) throw collectionNotFound();
    const details = note?.trim() ? note.trim() : null;
    const existed = await this.prisma.feedReport.findUnique({
      where: { reporterId_collectionId: { reporterId: userId, collectionId } },
      select: { id: true },
    });
    await this.prisma.feedReport.upsert({
      where: { reporterId_collectionId: { reporterId: userId, collectionId } },
      create: {
        targetType: 'COLLECTION',
        collectionId,
        reporterId: userId,
        reason: FEED_REPORT_REASONS[reason],
        note: details,
      },
      update: {},
    });
    if (!existed) {
      await this.alerts.feedReported(
        { type: 'collection', id: collectionId },
        FEED_REPORT_REASONS[reason],
      );
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────────────

  private async viewOf(userId: string, row: CollectionRow): Promise<FeedCollectionView> {
    const viewer = await this.context.viewer(userId);
    const [view] = await this.views(viewer, [row]);
    return view!;
  }

  /** Each collection with the posts in it the viewer may see, and its cover. */
  private async views(
    viewer: FeedViewer,
    rows: readonly CollectionRow[],
  ): Promise<FeedCollectionView[]> {
    if (rows.length === 0) return [];
    const links = await this.prisma.feedCollectionPost.findMany({
      where: {
        collectionId: { in: rows.map((row) => row.id) },
        post: { AND: [visibleTo(viewer), NOT_REMOVED] },
      },
      orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
      select: { collectionId: true, postId: true },
    });
    const postsOf = new Map<string, string[]>();
    for (const link of links) {
      postsOf.set(link.collectionId, [...(postsOf.get(link.collectionId) ?? []), link.postId]);
    }
    const covers = await this.covers([...postsOf.values()].map((ids) => ids[0]!));
    return rows.map((row) => {
      const postIds = postsOf.get(row.id) ?? [];
      return {
        id: row.id,
        ownerId: row.ownerId,
        title: row.title,
        isMine: row.ownerId === viewer.id,
        postCount: postIds.length,
        postIds,
        cover: postIds[0] ? (covers.get(postIds[0]) ?? null) : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  private async covers(postIds: readonly string[]): Promise<Map<string, FeedCollectionCoverView>> {
    if (postIds.length === 0) return new Map();
    const now = new Date();
    const posts = await this.prisma.feedPost.findMany({
      where: { id: { in: [...postIds] } },
      select: COVER_SELECT,
    });
    const entries = await Promise.all(
      posts.map(async (post) => {
        const file = coverFileOf(post);
        if (!file) return null;
        const [url, posterUrl] = await Promise.all([
          this.context.fileUrl(file.key, file.contentType, now),
          file.posterKey
            ? this.context.fileUrl(file.posterKey, posterContentType(file.posterKey), now)
            : Promise.resolve(null),
        ]);
        return [post.id, { kind: file.kind, url, posterUrl }] as const;
      }),
    );
    return new Map(entries.filter((entry) => entry !== null));
  }

  /** Blocked either way, or an account that isn't active: as if there were no such person. */
  private async assertProfileVisible(viewer: FeedViewer, ownerId: string): Promise<void> {
    if (ownerId === viewer.id) return;
    if (viewer.blockedIds.includes(ownerId)) throw personNotFound();
    const exists = await this.prisma.user.count({ where: { id: ownerId, status: 'ACTIVE' } });
    if (exists === 0) throw personNotFound();
  }

  private async visibleCollection(viewer: FeedViewer, id: string): Promise<CollectionRow> {
    const row = await this.prisma.feedCollection.findUnique({ where: { id } });
    if (!row || row.status !== 'LIVE') throw collectionNotFound();
    if (row.ownerId === viewer.id) return row;
    if (viewer.blockedIds.includes(row.ownerId)) throw collectionNotFound();
    const active = await this.prisma.user.count({ where: { id: row.ownerId, status: 'ACTIVE' } });
    if (active === 0) throw collectionNotFound();
    return row;
  }

  /** The candidate's own live collection; anyone else's (or a removed one) is "not available". */
  private async owned(userId: string, id: string): Promise<CollectionRow> {
    const row = await this.prisma.feedCollection.findUnique({ where: { id } });
    if (!row || row.ownerId !== userId || row.status !== 'LIVE') throw collectionNotFound();
    return row;
  }

  private async assertTitleFree(userId: string, title: string, exceptId?: string): Promise<void> {
    // Titles are citext: equality ignores case. Removed collections don't hold their name.
    const taken = await this.prisma.feedCollection.count({
      where: { ownerId: userId, title, ...LIVE, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (taken > 0) throw collectionNameTaken();
  }

  /** Only the candidate's own posts and reels go in, and not removed ones. */
  private async assertOwnPosts(userId: string, postIds: readonly string[]): Promise<void> {
    if (postIds.length > RULES.maxPosts) {
      throw invalidField(
        'postIds',
        'arrayMaxSize',
        `A collection can hold up to ${RULES.maxPosts} posts.`,
      );
    }
    if (postIds.length === 0) return;
    const owned = await this.prisma.feedPost.findMany({
      where: { id: { in: [...postIds] }, authorId: userId, ...NOT_REMOVED },
      select: { id: true },
    });
    if (
      notOwned(
        postIds,
        owned.map((post) => post.id),
      ).length > 0
    ) {
      throw invalidField(
        'postIds',
        'isOwnPost',
        'Collections can only hold your own posts and reels.',
      );
    }
  }

  /** Keeps when each post that stays was first added. */
  private async replacePosts(
    tx: Prisma.TransactionClient,
    collectionId: string,
    postIds: readonly string[],
  ): Promise<void> {
    const before = await tx.feedCollectionPost.findMany({
      where: { collectionId },
      select: { postId: true, addedAt: true },
    });
    const addedAt = new Map(before.map((row) => [row.postId, row.addedAt]));
    await tx.feedCollectionPost.deleteMany({ where: { collectionId } });
    if (postIds.length === 0) return;
    const now = new Date();
    await tx.feedCollectionPost.createMany({
      data: postIds.map((postId, index) => ({
        collectionId,
        postId,
        position: index + 1,
        addedAt: addedAt.get(postId) ?? now,
      })),
    });
  }

  /** Two saves racing for the same name: the second is told the name is taken. */
  private async saving<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw collectionNameTaken();
      }
      throw error;
    }
  }

  private position(cursor: string | undefined): number {
    const position = decodePositionCursor(cursor);
    if (cursor && position === null) {
      throw invalidField('cursor', 'isCursor', 'This page link has expired.');
    }
    return position ?? 0;
  }
}
