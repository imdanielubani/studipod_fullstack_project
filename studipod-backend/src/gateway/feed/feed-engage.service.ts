import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import {
  COMMENT_REPORT_REASONS,
  FEED_CANDIDATE_RULES as RULES,
  FEED_REPORT_REASONS,
  type FeedReportReason,
} from '../../modules/feed/feed.constants';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { FeedContextService, type FeedPersonView, type FeedViewer } from './feed-context.service';
import {
  commentNotFound,
  feedNotAllowed,
  feedNotFound,
  invalidField,
  personNotFound,
} from './feed.errors';
import { decodeCursor, encodeCursor, visibleTo } from './feed-where';

export interface LikeStateView {
  readonly isLiked: boolean;
  readonly likeCount: number;
}

export interface LikersPageView {
  readonly items: readonly FeedPersonView[];
  readonly nextCursor: string | null;
  readonly total: number;
}

export type DismissalKind = 'hide' | 'notInterested';

/** Liking, saving, hiding, muting, unfollowing, watching, sharing and reporting. */
@Injectable()
export class FeedEngageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly events: EventNotifications,
    private readonly alerts: AdminAlerts,
  ) {}

  async like(userId: string, postId: string, isLiked: boolean): Promise<LikeStateView> {
    await this.visiblePost(userId, postId, { live: true });
    if (isLiked) {
      await this.prisma.feedLike.upsert({
        where: { postId_userId: { postId, userId } },
        create: { postId, userId },
        update: {},
      });
      // The author hears it (grouped per post, once per person); never fails the like.
      await this.events.feedLiked(postId, userId);
    } else {
      await this.prisma.feedLike.deleteMany({ where: { postId, userId } });
    }
    const likeCount = await this.prisma.feedLike.count({ where: { postId } });
    return { isLiked, likeCount };
  }

  async likers(
    userId: string,
    postId: string,
    cursor: string | undefined,
  ): Promise<LikersPageView> {
    const viewer = await this.visiblePost(userId, postId, { live: false });
    const after = decodeCursor(cursor);
    const where = {
      postId,
      userId: { notIn: [...viewer.blockedIds] },
      user: { status: 'ACTIVE' as const },
    };
    const [rows, total] = await Promise.all([
      this.prisma.feedLike.findMany({
        where: {
          ...where,
          ...(after
            ? {
                OR: [
                  { createdAt: { lt: after.at } },
                  { createdAt: after.at, userId: { lt: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
        take: RULES.likersPageSize + 1,
        select: { userId: true, createdAt: true },
      }),
      this.prisma.feedLike.count({ where }),
    ]);
    const page = rows.slice(0, RULES.likersPageSize);
    const people = await this.context.people(
      viewer,
      page.map((row) => row.userId),
    );
    const last = page.at(-1);
    return {
      items: page.flatMap((row) => {
        const person = people.get(row.userId);
        return person ? [person] : [];
      }),
      nextCursor:
        rows.length > RULES.likersPageSize && last
          ? encodeCursor({ at: last.createdAt, id: last.userId })
          : null,
      total,
    };
  }

  async save(userId: string, postId: string, isSaved: boolean): Promise<{ isSaved: boolean }> {
    if (isSaved) {
      await this.visiblePost(userId, postId, { live: true });
      await this.prisma.feedSave.upsert({
        where: { postId_userId: { postId, userId } },
        create: { postId, userId },
        update: {},
      });
    } else {
      // Unsaving works even after the post stops being visible (it leaves Saved).
      await this.prisma.feedSave.deleteMany({ where: { postId, userId } });
    }
    return { isSaved };
  }

  async dismiss(userId: string, postId: string, kind: DismissalKind): Promise<void> {
    const post = await this.visiblePost(userId, postId, { live: true });
    if (post.authorOf === userId) throw feedNotAllowed('You can’t hide your own post.');
    const dbKind = kind === 'hide' ? 'HIDE' : 'NOT_INTERESTED';
    await this.prisma.feedDismissal.upsert({
      where: { postId_userId: { postId, userId } },
      create: { postId, userId, kind: dbKind },
      update: { kind: dbKind },
    });
  }

  async undismiss(userId: string, postId: string): Promise<void> {
    await this.prisma.feedDismissal.deleteMany({ where: { postId, userId } });
  }

  async mute(userId: string, personId: string, isMuted: boolean): Promise<void> {
    if (personId === userId) throw feedNotAllowed('You can’t mute yourself.');
    if (isMuted) {
      await this.requirePerson(personId);
      await this.prisma.feedMute.upsert({
        where: { userId_mutedId: { userId, mutedId: personId } },
        create: { userId, mutedId: personId },
        update: {},
      });
    } else {
      await this.prisma.feedMute.deleteMany({ where: { userId, mutedId: personId } });
    }
  }

  /** Settings › Muted and blocked: people muted in the feed, most recent first. */
  async mutes(userId: string): Promise<{ items: (FeedPersonView & { mutedAt: string })[] }> {
    const viewer = await this.context.viewer(userId);
    const rows = await this.prisma.feedMute.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { mutedId: true, createdAt: true },
    });
    const people = await this.context.people(
      viewer,
      rows.map((row) => row.mutedId),
    );
    return {
      items: rows.flatMap((row) => {
        const person = people.get(row.mutedId);
        return person ? [{ ...person, mutedAt: row.createdAt.toISOString() }] : [];
      }),
    };
  }

  async unfollow(userId: string, partnerId: string, isUnfollowed: boolean): Promise<void> {
    if (isUnfollowed) {
      const viewer = await this.context.viewer(userId);
      if (!viewer.partnerIds.has(partnerId)) {
        throw feedNotAllowed('You can only unfollow your study partners.');
      }
      await this.prisma.feedUnfollow.upsert({
        where: { userId_partnerId: { userId, partnerId } },
        create: { userId, partnerId },
        update: {},
      });
    } else {
      await this.prisma.feedUnfollow.deleteMany({ where: { userId, partnerId } });
    }
  }

  async seen(userId: string, postId: string): Promise<void> {
    await this.visiblePost(userId, postId, { live: false });
    await this.prisma.feedReelView.upsert({
      where: { postId_userId: { postId, userId } },
      create: { postId, userId },
      update: {},
    });
  }

  /** Counts a share (link copied or sent in a chat). */
  async share(userId: string, postId: string): Promise<{ shareCount: number }> {
    await this.visiblePost(userId, postId, { live: true });
    const post = await this.prisma.feedPost.update({
      where: { id: postId },
      data: { shareCount: { increment: 1 } },
      select: { shareCount: true },
    });
    return { shareCount: post.shareCount };
  }

  /**
   * Reports a post, reel or comment to admin Feed. Reporting the same thing twice keeps the
   * first report. The person who posted it is never told who reported it.
   */
  async report(
    userId: string,
    target: { readonly type: 'post' | 'comment'; readonly id: string },
    reason: FeedReportReason,
    note: string | undefined,
  ): Promise<void> {
    const text = FEED_REPORT_REASONS[reason];
    const details = note?.trim() ? note.trim() : null;
    if (target.type === 'post') {
      const post = await this.visiblePost(userId, target.id, { live: true });
      if (post.authorOf === userId) throw feedNotAllowed('You can’t report your own post.');
      const existed = await this.prisma.feedReport.findUnique({
        where: { reporterId_postId: { reporterId: userId, postId: target.id } },
        select: { id: true },
      });
      await this.prisma.feedReport.upsert({
        where: { reporterId_postId: { reporterId: userId, postId: target.id } },
        create: {
          targetType: 'POST',
          postId: target.id,
          reporterId: userId,
          reason: text,
          note: details,
        },
        update: {},
      });
      if (!existed) await this.alerts.feedReported(target, text);
      return;
    }
    if (!(COMMENT_REPORT_REASONS as readonly string[]).includes(reason)) {
      throw invalidField('reason', 'isIn', 'Choose a reason that fits a comment.');
    }
    const comment = await this.prisma.feedComment.findFirst({
      where: { id: target.id, status: 'LIVE' },
      select: { authorId: true, postId: true },
    });
    if (!comment) throw commentNotFound();
    if (comment.authorId === userId) throw feedNotAllowed('You can’t report your own comment.');
    await this.visiblePost(userId, comment.postId, { live: true });
    const existed = await this.prisma.feedReport.findUnique({
      where: { reporterId_commentId: { reporterId: userId, commentId: target.id } },
      select: { id: true },
    });
    await this.prisma.feedReport.upsert({
      where: { reporterId_commentId: { reporterId: userId, commentId: target.id } },
      create: {
        targetType: 'COMMENT',
        commentId: target.id,
        reporterId: userId,
        reason: text,
        note: details,
      },
      update: {},
    });
    if (!existed) await this.alerts.feedReported(target, text);
  }

  /** The post if the viewer may see it (and, with `live`, it is live). */
  private async visiblePost(
    userId: string,
    postId: string,
    options: { readonly live: boolean },
  ): Promise<FeedViewer & { authorOf: string }> {
    const viewer = await this.context.viewer(userId);
    const post = await this.prisma.feedPost.findFirst({
      where: {
        AND: [{ id: postId }, visibleTo(viewer), options.live ? { status: 'LIVE' } : {}],
      },
      select: { authorId: true },
    });
    if (!post) throw feedNotFound();
    return { ...viewer, authorOf: post.authorId };
  }

  private async requirePerson(personId: string): Promise<void> {
    const count = await this.prisma.user.count({ where: { id: personId } });
    if (count === 0) throw personNotFound();
  }
}
