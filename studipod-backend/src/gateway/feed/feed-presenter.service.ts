import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import { FeedContextService, type FeedViewer, type PeopleMap } from './feed-context.service';
import {
  commentInclude,
  commentView,
  filesOf,
  postView,
  type CommentRecord,
  type FeedCommentView,
  type FeedPostView,
  type FileLinks,
  type PostRecord,
} from './feed-views';

/** Turns feed records into what the viewer is shown, with as few queries as a page needs. */
@Injectable()
export class FeedPresenterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: FeedContextService,
  ) {}

  async posts(
    viewer: FeedViewer,
    records: readonly PostRecord[],
    options: { readonly withComments?: boolean } = {},
  ): Promise<FeedPostView[]> {
    if (records.length === 0) return [];
    const now = new Date();
    const ids = records.map((record) => record.id);
    const [likedBy, comments, links, catalogue] = await Promise.all([
      this.likedBy(viewer, ids),
      options.withComments === false
        ? Promise.resolve(new Map<string, CommentRecord[]>())
        : this.previewComments(viewer, ids),
      this.links(records, now),
      this.context.catalogue(),
    ]);
    const personIds = new Set<string>(records.map((record) => record.authorId));
    for (const id of likedBy.values()) personIds.add(id);
    for (const list of comments.values())
      for (const comment of list) personIds.add(comment.authorId);
    const people = await this.context.people(viewer, personIds);
    const examNames = new Map<string, string>();
    for (const record of records) {
      for (const { examId } of record.exams) {
        examNames.set(examId, catalogue.exam(examId)?.name ?? examId);
      }
    }
    return records.map((record) =>
      postView({
        record,
        viewerId: viewer.id,
        people,
        links,
        examNames,
        likedById: likedBy.get(record.id) ?? null,
        previewComments: (comments.get(record.id) ?? []).map((comment) =>
          commentView(comment, viewer.id, record.authorId, people),
        ),
      }),
    );
  }

  async post(viewer: FeedViewer, record: PostRecord): Promise<FeedPostView> {
    const [view] = await this.posts(viewer, [record]);
    return view!;
  }

  /** Comments, each with its replies, as the viewer sees them. */
  async comments(
    viewer: FeedViewer,
    postAuthorId: string,
    topLevel: readonly CommentRecord[],
    replies: readonly CommentRecord[],
  ): Promise<FeedCommentView[]> {
    const people = await this.context.people(viewer, [
      ...topLevel.map((comment) => comment.authorId),
      ...replies.map((comment) => comment.authorId),
    ]);
    return topLevel.map((comment) =>
      commentView(
        comment,
        viewer.id,
        postAuthorId,
        people,
        replies
          .filter((reply) => reply.parentId === comment.id)
          .map((reply) => commentView(reply, viewer.id, postAuthorId, people)),
      ),
    );
  }

  async comment(
    viewer: FeedViewer,
    postAuthorId: string,
    record: CommentRecord,
  ): Promise<FeedCommentView> {
    const people: PeopleMap = await this.context.people(viewer, [record.authorId]);
    return commentView(record, viewer.id, postAuthorId, people);
  }

  /** For each post, someone who liked it: a study partner when one did, else anyone else. */
  private async likedBy(viewer: FeedViewer, postIds: string[]): Promise<Map<string, string>> {
    const hidden = [viewer.id, ...viewer.blockedIds];
    const [partners, others] = await Promise.all([
      viewer.partnerIds.size === 0
        ? Promise.resolve([])
        : this.prisma.feedLike.findMany({
            where: { postId: { in: postIds }, userId: { in: [...viewer.partnerIds] } },
            distinct: ['postId'],
            orderBy: { createdAt: 'desc' },
            select: { postId: true, userId: true },
          }),
      this.prisma.feedLike.findMany({
        where: {
          postId: { in: postIds },
          userId: { notIn: hidden },
          user: { status: 'ACTIVE' },
        },
        distinct: ['postId'],
        orderBy: { createdAt: 'desc' },
        select: { postId: true, userId: true },
      }),
    ]);
    const result = new Map(others.map((like) => [like.postId, like.userId]));
    for (const like of partners) result.set(like.postId, like.userId);
    return result;
  }

  /** The first top-level comments on each post, from people the viewer can see. */
  private async previewComments(
    viewer: FeedViewer,
    postIds: string[],
  ): Promise<Map<string, CommentRecord[]>> {
    const lists = await Promise.all(
      postIds.map((postId) =>
        this.prisma.feedComment.findMany({
          where: {
            postId,
            parentId: null,
            status: 'LIVE',
            authorId: { notIn: [...viewer.blockedIds] },
          },
          include: commentInclude(viewer.id),
          orderBy: { createdAt: 'asc' },
          take: RULES.previewComments,
        }),
      ),
    );
    return new Map(postIds.map((postId, index) => [postId, lists[index] ?? []]));
  }

  private async links(records: readonly PostRecord[], now: Date): Promise<FileLinks> {
    const files = records.flatMap(filesOf);
    const urls = await Promise.all(
      files.map((file) => this.context.fileUrl(file.key, file.contentType, now)),
    );
    return new Map(files.map((file, index) => [file.key, urls[index] ?? null]));
  }
}
