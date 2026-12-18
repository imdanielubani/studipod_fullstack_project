import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import { FeedContextService, type FeedPersonView, type FeedViewer } from './feed-context.service';
import { feedNotFound, invalidField, personNotFound } from './feed.errors';
import { FeedPresenterService } from './feed-presenter.service';
import { postInclude, type FeedPostView } from './feed-views';
import {
  decodeCursor,
  freshFor,
  NEWEST_FIRST,
  notDismissedBy,
  olderThan,
  pageOf,
  visibleTo,
} from './feed-where';

export interface FeedPageView {
  readonly items: readonly FeedPostView[];
  /** Pass as `cursor` for the next page; null on the last one. */
  readonly nextCursor: string | null;
}

export interface PartnerReelGroupView {
  readonly person: FeedPersonView;
  /** Oldest first, the order they play in. */
  readonly reels: readonly FeedPostView[];
  readonly hasUnseen: boolean;
}

export interface PartnerReelsView {
  /** The viewer's own reels from the last 24 hours, newest first. */
  readonly mine: readonly FeedPostView[];
  /** Partners with reels from the last 24 hours: unwatched first, then newest. */
  readonly groups: readonly PartnerReelGroupView[];
}

export type ReelsTab = 'forYou' | 'partners';

/** Reading the feed: Home, one post, Reels, Partner reels, profiles and Saved. */
@Injectable()
export class FeedReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly presenter: FeedPresenterService,
  ) {}

  /** Feed home: posts and reels from the last 24 hours, newest first. */
  async home(userId: string, cursor: string | undefined, size?: number): Promise<FeedPageView> {
    const viewer = await this.context.viewer(userId);
    const where: Prisma.FeedPostWhereInput = {
      AND: [
        visibleTo(viewer),
        freshFor(viewer, new Date()),
        notDismissedBy(viewer),
        { status: { not: 'REMOVED' } },
        olderThan(this.cursor(cursor)),
      ],
    };
    return this.page(viewer, where, size ?? RULES.pageSize);
  }

  /** How many posts went live for the viewer since `since` ("3 new posts"). */
  async newCount(userId: string, since: Date): Promise<{ count: number }> {
    const viewer = await this.context.viewer(userId);
    const count = await this.prisma.feedPost.count({
      where: {
        AND: [
          visibleTo(viewer),
          freshFor(viewer, new Date()),
          notDismissedBy(viewer),
          { authorId: { not: userId }, status: 'LIVE', publishedAt: { gt: since } },
        ],
      },
    });
    return { count };
  }

  async post(userId: string, postId: string): Promise<FeedPostView> {
    const viewer = await this.context.viewer(userId);
    const record = await this.prisma.feedPost.findFirst({
      where: { AND: [{ id: postId }, visibleTo(viewer)] },
      include: postInclude(viewer.id),
    });
    if (!record) throw feedNotFound();
    return this.presenter.post(viewer, record);
  }

  /**
   * Reels from the last 24 hours. "For you": everyone the viewer can see except their study
   * partners; "Partners": their partners' reels (not those they unfollowed).
   */
  async reels(userId: string, tab: ReelsTab, cursor: string | undefined): Promise<FeedPageView> {
    const viewer = await this.context.viewer(userId);
    const partners = [...viewer.partnerIds];
    const where: Prisma.FeedPostWhereInput = {
      AND: [
        { kind: 'REEL', status: 'LIVE' },
        visibleTo(viewer),
        freshFor(viewer, new Date()),
        notDismissedBy(viewer),
        tab === 'partners'
          ? { authorId: { in: partners } }
          : { authorId: { notIn: [...partners, userId] } },
        olderThan(this.cursor(cursor)),
      ],
    };
    return this.page(viewer, where, RULES.pageSize);
  }

  /** Feed › Partner reels: the viewer's own reels and each partner's, from the last day. */
  async partnerReels(userId: string): Promise<PartnerReelsView> {
    const viewer = await this.context.viewer(userId);
    const now = new Date();
    const records = await this.prisma.feedPost.findMany({
      where: {
        AND: [
          { kind: 'REEL', status: { in: ['LIVE', 'HELD'] } },
          visibleTo(viewer),
          freshFor(viewer, now),
          notDismissedBy(viewer),
          { authorId: { in: [userId, ...viewer.partnerIds] } },
        ],
      },
      include: postInclude(viewer.id),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 300,
    });
    const views = await this.presenter.posts(viewer, records, { withComments: false });
    const mine = views.filter((view) => view.author.id === userId).reverse();
    const byPerson = new Map<string, FeedPostView[]>();
    for (const view of views) {
      if (view.author.id === userId) continue;
      byPerson.set(view.author.id, [...(byPerson.get(view.author.id) ?? []), view]);
    }
    const groups = [...byPerson.values()].map((reels) => ({
      person: reels[0]!.author,
      reels,
      hasUnseen: reels.some((reel) => !reel.isSeen),
    }));
    groups.sort((a, b) => {
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return b.reels.at(-1)!.postedAt.localeCompare(a.reels.at(-1)!.postedAt);
    });
    return { mine, groups };
  }

  /**
   * A profile's grid: everything the viewer may see from that person, newest first, with no
   * 24-hour limit. On their own profile the candidate also sees posts waiting for review,
   * hidden and removed ones.
   */
  async personPosts(
    userId: string,
    personId: string,
    cursor: string | undefined,
  ): Promise<FeedPageView> {
    const viewer = await this.context.viewer(userId);
    if (personId !== userId && viewer.blockedIds.includes(personId)) throw personNotFound();
    const exists = await this.prisma.user.count({ where: { id: personId, status: 'ACTIVE' } });
    if (exists === 0) throw personNotFound();
    const where: Prisma.FeedPostWhereInput = {
      AND: [{ authorId: personId }, visibleTo(viewer), olderThan(this.cursor(cursor))],
    };
    return this.page(viewer, where, RULES.maxPageSize);
  }

  /** Saved on the viewer's own profile: in the order they saved them, newest first. */
  async saved(userId: string, cursor: string | undefined): Promise<FeedPageView> {
    const viewer = await this.context.viewer(userId);
    const after = this.cursor(cursor);
    const saves = await this.prisma.feedSave.findMany({
      where: {
        userId,
        post: visibleTo(viewer),
        ...(after
          ? {
              OR: [
                { createdAt: { lt: after.at } },
                { createdAt: after.at, postId: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
      take: RULES.maxPageSize + 1,
      include: { post: { include: postInclude(viewer.id) } },
    });
    const { rows, nextCursor } = pageOf(
      saves.map((save) => ({ ...save, id: save.postId })),
      RULES.maxPageSize,
    );
    const items = await this.presenter.posts(
      viewer,
      rows.map((row) => row.post),
      { withComments: false },
    );
    return { items, nextCursor };
  }

  private async page(
    viewer: FeedViewer,
    where: Prisma.FeedPostWhereInput,
    size: number,
  ): Promise<FeedPageView> {
    const records = await this.prisma.feedPost.findMany({
      where,
      include: postInclude(viewer.id),
      orderBy: [...NEWEST_FIRST],
      take: size + 1,
    });
    const { rows, nextCursor } = pageOf(records, size);
    return { items: await this.presenter.posts(viewer, rows), nextCursor };
  }

  private cursor(value: string | undefined) {
    const cursor = decodeCursor(value);
    if (value && !cursor) throw invalidField('cursor', 'isCursor', 'This page link has expired.');
    return cursor;
  }
}
