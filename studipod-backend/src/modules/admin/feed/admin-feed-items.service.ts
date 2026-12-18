import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { AdminFeedMediaService } from './admin-feed-media.service';
import { AdminFeedPeopleService } from './admin-feed-people.service';
import { feedItemNotFound } from './admin-feed.errors';
import {
  ADMIN_SELECT,
  COMMENT_INCLUDE,
  CONTENT_INCLUDE,
  PHOTO_INCLUDE,
  commentView,
  contentView,
  historyOf,
  photoView,
  withoutOwnReports,
  type CommentView,
  type ContentView,
  type PhotoView,
} from './admin-feed-views';
import type { ContentKind } from './admin-feed.constants';

/** One post, reel, comment or photo with its reports, decision and history. */
@Injectable()
export class AdminFeedItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: AdminFeedPeopleService,
    private readonly files: AdminFeedMediaService,
  ) {}

  /** A post or reel. With `kind`, a reel asked for as a post (or the other way) is not found. */
  async content(id: string, kind?: ContentKind): Promise<ContentView> {
    const record = isUuid(id)
      ? await this.prisma.feedPost.findUnique({ where: { id }, include: CONTENT_INCLUDE })
      : null;
    if (!record || (kind && record.kind !== (kind === 'reel' ? 'REEL' : 'POST'))) {
      throw feedItemNotFound(
        kind === 'reel' ? 'We couldn’t find this reel.' : 'We couldn’t find this post.',
      );
    }
    const [author, activity, wasHeld, files] = await Promise.all([
      this.people.one(record.authorId),
      this.itemActivity(record.id),
      this.wasHeld(record.id, record.status),
      this.files.content(record),
    ]);
    const noun = record.kind === 'REEL' ? 'Reel' : 'Post';
    return contentView(
      record,
      withoutOwnReports(author, record.reports.length),
      new Date(),
      historyOf(noun, { at: record.createdAt, wasHeld }, record.reports, activity),
      files,
    );
  }

  async comment(id: string): Promise<CommentView> {
    const record = isUuid(id)
      ? await this.prisma.feedComment.findUnique({ where: { id }, include: COMMENT_INCLUDE })
      : null;
    if (!record) throw feedItemNotFound('We couldn’t find this comment.');
    const [author, activity] = await Promise.all([
      this.people.one(record.authorId),
      this.itemActivity(record.id),
    ]);
    return commentView(
      record,
      withoutOwnReports(author, record.reports.length),
      new Date(),
      historyOf('Comment', { at: record.createdAt, wasHeld: false }, record.reports, activity),
    );
  }

  async photo(id: string): Promise<PhotoView> {
    const record = isUuid(id)
      ? await this.prisma.feedPhoto.findUnique({ where: { id }, include: PHOTO_INCLUDE })
      : null;
    if (!record) throw feedItemNotFound('We couldn’t find this photo.');
    const [author, activity, file] = await Promise.all([
      this.people.one(record.post.authorId),
      this.itemActivity(record.id),
      this.files.media(record),
    ]);
    return photoView(
      record,
      withoutOwnReports(author, record.reports.length),
      new Date(),
      historyOf(
        'Photo',
        { at: record.createdAt, wasHeld: await this.wasHeld(record.postId, record.status) },
        record.reports,
        activity,
      ),
      file,
    );
  }

  private itemActivity(itemId: string) {
    return this.prisma.feedActivity.findMany({
      where: { itemId },
      orderBy: { createdAt: 'asc' },
      select: {
        createdAt: true,
        historyWord: true,
        historyDetail: true,
        reason: true,
        administrator: { select: ADMIN_SELECT },
      },
    });
  }

  /** Held now, or approved or declined after being held. */
  private async wasHeld(postId: string, status: string): Promise<boolean> {
    if (status === 'HELD') return true;
    const reviewed = await this.prisma.feedActivity.count({
      where: { itemId: postId, historyWord: { in: ['Approved', 'Declined'] } },
    });
    return reviewed > 0;
  }
}
