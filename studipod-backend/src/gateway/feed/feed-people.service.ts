import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import { FeedContextService, type FeedPersonView, type FeedViewer } from './feed-context.service';
import { FeedStoriesService } from './feed-stories.service';
import { personNotFound } from './feed.errors';
import { freshFor, visibleTo } from './feed-where';

export interface FeedProfileView {
  readonly person: FeedPersonView;
  /** Posts and reels the viewer can see (all of them on their own profile). */
  readonly postCount: number;
  /** Study partners who see their posts (partners who didn't unfollow them). */
  readonly followerCount: number;
  /** Study partners whose posts they see. */
  readonly followingCount: number;
  /** A reel from the last 24 hours the viewer hasn't watched: the ring on the photo. */
  readonly hasUnseenReel: boolean;
  /** Their stories the viewer may see now: 0 unless a study partner or themselves. */
  readonly storyCount: number;
  /** A story the viewer hasn't opened: the story ring on the photo. */
  readonly hasUnseenStory: boolean;
  readonly isMuted: boolean;
  /** A partner whose posts the viewer stopped seeing. */
  readonly isUnfollowed: boolean;
  /** The viewer's partners who are also theirs ("Followed by …"), up to 3. */
  readonly followedBy: readonly FeedPersonView[];
  readonly followedByCount: number;
  /** When they joined StudiPod: "Joined" on the About tab. */
  readonly joinedAt: string;
}

export type ConnectionKind = 'followers' | 'following';

export interface ConnectionsPageView {
  readonly items: readonly FeedPersonView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

const FOLLOWED_BY_SHOWN = 3;

/** People in the feed: profile headers and followers and following lists. */
@Injectable()
export class FeedPeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly stories: FeedStoriesService,
  ) {}

  async profile(userId: string, personId: string): Promise<FeedProfileView> {
    const viewer = await this.context.viewer(userId);
    await this.requireVisible(viewer, personId);
    const now = new Date();
    const [account, partners, unfollowedBy, unfollows, postCount, unseen, ring] = await Promise.all(
      [
        this.prisma.user.findUnique({ where: { id: personId }, select: { createdAt: true } }),
        this.partnersOf(personId),
        this.prisma.feedUnfollow.findMany({
          where: { partnerId: personId },
          select: { userId: true },
        }),
        this.prisma.feedUnfollow.findMany({
          where: { userId: personId },
          select: { partnerId: true },
        }),
        this.prisma.feedPost.count({ where: { AND: [{ authorId: personId }, visibleTo(viewer)] } }),
        personId === userId
          ? Promise.resolve(0)
          : this.prisma.feedPost.count({
              where: {
                AND: [
                  { authorId: personId, kind: 'REEL', status: 'LIVE' },
                  visibleTo(viewer),
                  freshFor(now),
                  { reelViews: { none: { userId } } },
                ],
              },
            }),
        this.stories.ringFor(viewer, personId),
      ],
    );
    const stoppedFollowing = new Set(unfollowedBy.map((row) => row.userId));
    const theyUnfollowed = new Set(unfollows.map((row) => row.partnerId));
    const mutual = personId === userId ? [] : partners.filter((id) => viewer.partnerIds.has(id));
    const people = await this.context.people(viewer, [
      personId,
      ...mutual.slice(0, FOLLOWED_BY_SHOWN),
    ]);
    const person = people.get(personId);
    if (!person || !account) throw personNotFound();
    return {
      person,
      postCount,
      followerCount: partners.filter((id) => !stoppedFollowing.has(id)).length,
      followingCount: partners.filter((id) => !theyUnfollowed.has(id)).length,
      hasUnseenReel: unseen > 0,
      storyCount: ring.storyCount,
      hasUnseenStory: ring.hasUnseen,
      isMuted: viewer.mutedIds.includes(personId),
      isUnfollowed: viewer.unfollowedIds.includes(personId),
      followedBy: mutual.slice(0, FOLLOWED_BY_SHOWN).flatMap((id) => {
        const found = people.get(id);
        return found ? [found] : [];
      }),
      followedByCount: mutual.length,
      joinedAt: account.createdAt.toISOString(),
    };
  }

  /** Followers or following, A to Z, a page at a time, optionally filtered by name. */
  async connections(
    userId: string,
    personId: string,
    kind: ConnectionKind,
    page: number,
    query: string | undefined,
  ): Promise<ConnectionsPageView> {
    const viewer = await this.context.viewer(userId);
    await this.requireVisible(viewer, personId);
    const partners = await this.partnersOf(personId);
    const unfollows =
      kind === 'followers'
        ? await this.prisma.feedUnfollow.findMany({
            where: { partnerId: personId },
            select: { userId: true },
          })
        : await this.prisma.feedUnfollow.findMany({
            where: { userId: personId },
            select: { userId: true, partnerId: true },
          });
    const excluded = new Set(
      unfollows.map((row) => ('partnerId' in row ? row.partnerId : row.userId)),
    );
    const blocked = new Set(viewer.blockedIds);
    const ids = partners.filter((id) => !excluded.has(id) && !blocked.has(id));
    const people = [...(await this.context.people(viewer, ids)).values()];
    const needle = query?.trim().toLowerCase();
    const matching = (
      needle ? people.filter((p) => p.fullName.toLowerCase().includes(needle)) : people
    ).sort((a, b) => a.fullName.localeCompare(b.fullName));
    const pageSize = RULES.likersPageSize;
    return {
      items: matching.slice((page - 1) * pageSize, page * pageSize),
      total: matching.length,
      page,
      pageSize,
    };
  }

  private async partnersOf(personId: string): Promise<string[]> {
    const rows = await this.prisma.partnership.findMany({
      where: {
        endedAt: null,
        OR: [{ userAId: personId }, { userBId: personId }],
        userA: { status: 'ACTIVE' },
        userB: { status: 'ACTIVE' },
      },
      select: { userAId: true, userBId: true },
    });
    return rows.map((row) => (row.userAId === personId ? row.userBId : row.userAId));
  }

  private async requireVisible(viewer: FeedViewer, personId: string): Promise<void> {
    if (personId !== viewer.id && viewer.blockedIds.includes(personId)) throw personNotFound();
    const count = await this.prisma.user.count({ where: { id: personId, status: 'ACTIVE' } });
    if (count === 0) throw personNotFound();
  }
}
