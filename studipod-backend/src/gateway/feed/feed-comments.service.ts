import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { FeedContextService, type FeedViewer } from './feed-context.service';
import { commentNotFound, commentsOff, feedNotFound, invalidField } from './feed.errors';
import { FeedPresenterService } from './feed-presenter.service';
import { commentInclude, type FeedCommentView } from './feed-views';
import { decodeCursor, encodeCursor, visibleTo } from './feed-where';

export interface CommentPageView {
  /** Oldest first, each with its replies. */
  readonly items: readonly FeedCommentView[];
  readonly nextCursor: string | null;
  /** Live comments and replies on the post. */
  readonly total: number;
}

export interface CommentLikeView {
  readonly isLiked: boolean;
  readonly likeCount: number;
}

/** Comments and replies on posts and reels. */
@Injectable()
export class FeedCommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
    private readonly presenter: FeedPresenterService,
    private readonly events: EventNotifications,
  ) {}

  async list(userId: string, postId: string, cursor: string | undefined): Promise<CommentPageView> {
    const { viewer, post } = await this.visiblePost(userId, postId);
    const after = decodeCursor(cursor);
    if (cursor && !after) throw invalidField('cursor', 'isCursor', 'This page link has expired.');
    const hidden = { authorId: { notIn: [...viewer.blockedIds] } };
    const [topLevel, total] = await Promise.all([
      this.prisma.feedComment.findMany({
        where: {
          postId,
          parentId: null,
          status: 'LIVE',
          ...hidden,
          ...(after
            ? {
                OR: [
                  { createdAt: { gt: after.at } },
                  { createdAt: after.at, id: { gt: after.id } },
                ],
              }
            : {}),
        },
        include: commentInclude(viewer.id),
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: RULES.commentsPageSize + 1,
      }),
      this.prisma.feedComment.count({ where: { postId, status: 'LIVE', ...hidden } }),
    ]);
    const page = topLevel.slice(0, RULES.commentsPageSize);
    const replies = page.length
      ? await this.prisma.feedComment.findMany({
          where: { parentId: { in: page.map((comment) => comment.id) }, status: 'LIVE', ...hidden },
          include: commentInclude(viewer.id),
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
      : [];
    const last = page.at(-1);
    return {
      items: await this.presenter.comments(viewer, post.authorId, page, replies),
      nextCursor:
        topLevel.length > RULES.commentsPageSize && last
          ? encodeCursor({ at: last.createdAt, id: last.id })
          : null,
      total,
    };
  }

  /** Adds a comment, or a reply to a top-level comment (a reply to a reply joins its thread). */
  async add(
    userId: string,
    postId: string,
    text: string,
    parentId: string | undefined,
  ): Promise<FeedCommentView> {
    const { viewer, post } = await this.visiblePost(userId, postId);
    if (post.status !== 'LIVE' && post.authorId !== userId) throw feedNotFound();
    if (post.commentsOff) throw commentsOff();
    const body = text.trim();
    if (!body) throw invalidField('text', 'isNotEmpty', 'Write a comment first.');
    let threadId: string | null = null;
    if (parentId) {
      const parent = await this.prisma.feedComment.findFirst({
        where: { id: parentId, postId, status: 'LIVE' },
        select: { id: true, parentId: true },
      });
      if (!parent) throw commentNotFound();
      threadId = parent.parentId ?? parent.id;
    }
    const record = await this.prisma.feedComment.create({
      data: { postId, authorId: userId, text: body, parentId: threadId },
      include: commentInclude(userId),
    });
    // The post's author and the person replied to hear it; never fails the comment.
    await this.events.feedCommented({
      postId,
      commentId: record.id,
      authorId: userId,
      repliedToId: parentId ?? null,
    });
    return this.presenter.comment(viewer, post.authorId, record);
  }

  /** Deletes a comment the candidate wrote, or any comment on their own post, with its replies. */
  async remove(userId: string, commentId: string): Promise<void> {
    const comment = await this.prisma.feedComment.findFirst({
      where: { id: commentId, status: { not: 'REMOVED' } },
      select: { authorId: true, post: { select: { authorId: true } } },
    });
    if (!comment || (comment.authorId !== userId && comment.post.authorId !== userId)) {
      throw commentNotFound();
    }
    await this.prisma.feedComment.delete({ where: { id: commentId } });
  }

  async like(userId: string, commentId: string, isLiked: boolean): Promise<CommentLikeView> {
    const comment = await this.prisma.feedComment.findFirst({
      where: { id: commentId, status: 'LIVE' },
      select: { postId: true },
    });
    if (!comment) throw commentNotFound();
    await this.visiblePost(userId, comment.postId);
    if (isLiked) {
      await this.prisma.feedCommentLike.upsert({
        where: { commentId_userId: { commentId, userId } },
        create: { commentId, userId },
        update: {},
      });
      // The comment's author hears it (grouped per comment, once per person); never fails the like.
      await this.events.feedCommentLiked(commentId, userId);
    } else {
      await this.prisma.feedCommentLike.deleteMany({ where: { commentId, userId } });
    }
    const likeCount = await this.prisma.feedCommentLike.count({ where: { commentId } });
    return { isLiked, likeCount };
  }

  private async visiblePost(userId: string, postId: string) {
    const viewer: FeedViewer = await this.context.viewer(userId);
    const post = await this.prisma.feedPost.findFirst({
      where: { AND: [{ id: postId }, visibleTo(viewer)] },
      select: { authorId: true, status: true, commentsOff: true },
    });
    if (!post) throw feedNotFound();
    return { viewer, post };
  }
}
