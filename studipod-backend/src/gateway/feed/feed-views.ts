import { posterContentType } from '../../modules/file-storage/feed-media';
import type { Prisma } from '../../database/prisma/generated/client';
import type { FeedAspect, FeedAudienceName } from '../../modules/feed/feed.constants';
import type { FeedPersonView, PeopleMap } from './feed-context.service';

// What the candidate Feed returns. Times are ISO strings; files are short-lived signed links.

export type FeedPostStatus = 'live' | 'inReview' | 'hidden' | 'removed';

export interface FeedMediaView {
  readonly id: string;
  readonly kind: 'photo' | 'video';
  /** Null when files can't be shown (storage isn't set up). */
  readonly url: string | null;
  /** Videos: the cover still. */
  readonly posterUrl: string | null;
  /** The words for screen readers; empty when the author didn't add any. */
  readonly alt: string;
  readonly width: number | null;
  readonly height: number | null;
  readonly durationSeconds: number | null;
}

export interface FeedVideoView {
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly contentType: string;
  /** The part that plays, in milliseconds from the start of the file. */
  readonly startMs: number;
  readonly endMs: number;
  readonly durationSeconds: number;
}

export interface FeedCommentView {
  readonly id: string;
  readonly author: FeedPersonView;
  readonly text: string;
  readonly createdAt: string;
  readonly likeCount: number;
  readonly isLiked: boolean;
  /** The viewer wrote it. */
  readonly isMine: boolean;
  /** The viewer may delete it: they wrote it, or it's on their post. */
  readonly canDelete: boolean;
  /** Top-level comments: their replies, oldest first. Replies: empty. */
  readonly replies: readonly FeedCommentView[];
}

export interface FeedPostView {
  readonly id: string;
  readonly kind: 'post' | 'reel';
  readonly author: FeedPersonView;
  readonly caption: string;
  readonly media: readonly FeedMediaView[];
  /** Reels only. */
  readonly video: FeedVideoView | null;
  readonly aspect: FeedAspect;
  readonly audience: FeedAudienceName;
  /** The exams it is shared with (audience "exam"). */
  readonly exams: readonly { readonly id: string; readonly name: string }[];
  /** When it went live; for a post waiting for review, when it was posted. */
  readonly postedAt: string;
  readonly likeCount: number;
  readonly isLiked: boolean;
  /** Someone who liked it, a study partner first ("Liked by Chidi Okafor and 23 others"). */
  readonly likedBy: FeedPersonView | null;
  readonly commentCount: number;
  readonly shareCount: number;
  readonly isSaved: boolean;
  readonly isEdited: boolean;
  readonly commentsOff: boolean;
  /** Reels: the viewer has watched it. Posts: always true. */
  readonly isSeen: boolean;
  /** Only the author sees anything but "live". */
  readonly status: FeedPostStatus;
  /** The author's own removed or hidden item: why, and when. */
  readonly moderation: { readonly reason: string; readonly at: string } | null;
  /** The first comments, for the feed card. */
  readonly previewComments: readonly FeedCommentView[];
}

/** What a post needs to be shown to one viewer. */
export function postInclude(viewerId: string) {
  return {
    photos: { where: { status: { not: 'REMOVED' } }, orderBy: { position: 'asc' } },
    exams: { select: { examId: true } },
    likes: { where: { userId: viewerId }, select: { userId: true } },
    saves: { where: { userId: viewerId }, select: { userId: true } },
    reelViews: { where: { userId: viewerId }, select: { userId: true } },
    _count: { select: { likes: true, comments: { where: { status: 'LIVE' } } } },
  } as const satisfies Prisma.FeedPostInclude;
}

export type PostRecord = Prisma.FeedPostGetPayload<{ include: ReturnType<typeof postInclude> }>;

const STATUS: Record<PostRecord['status'], FeedPostStatus> = {
  LIVE: 'live',
  HELD: 'inReview',
  HIDDEN: 'hidden',
  REMOVED: 'removed',
};

const AUDIENCE: Record<PostRecord['audience'], FeedAudienceName> = {
  EVERYONE: 'everyone',
  EXAM: 'exam',
  PARTNERS: 'partners',
};

export const AUDIENCE_TO_DB: Record<FeedAudienceName, PostRecord['audience']> = {
  everyone: 'EVERYONE',
  exam: 'EXAM',
  partners: 'PARTNERS',
};

export const isAspect = (value: string): value is FeedAspect =>
  value === 'original' || value === '1:1' || value === '4:5' || value === '16:9';

/** Signed links for every file a post shows, by object key. */
export type FileLinks = ReadonlyMap<string, string | null>;

/** Every file key a post shows, with its content type, for signing. */
export function filesOf(record: PostRecord): { key: string; contentType: string }[] {
  const files: { key: string; contentType: string }[] = [];
  for (const photo of record.photos) {
    files.push({
      key: photo.fileKey,
      contentType: photo.contentType ?? (photo.kind === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
    });
    if (photo.posterKey)
      files.push({ key: photo.posterKey, contentType: posterContentType(photo.posterKey) });
  }
  if (record.videoKey) {
    files.push({ key: record.videoKey, contentType: record.videoContentType ?? 'video/mp4' });
  }
  if (record.posterKey)
    files.push({ key: record.posterKey, contentType: posterContentType(record.posterKey) });
  return files;
}

export interface PostViewInput {
  readonly record: PostRecord;
  readonly viewerId: string;
  readonly people: PeopleMap;
  readonly links: FileLinks;
  readonly examNames: ReadonlyMap<string, string>;
  readonly likedById: string | null;
  readonly previewComments: readonly FeedCommentView[];
}

const link = (links: FileLinks, key: string | null): string | null =>
  key ? (links.get(key) ?? null) : null;

/** A person who is no longer in the directory (account closed): shown without details. */
export function unknownPerson(id: string): FeedPersonView {
  return {
    id,
    fullName: 'StudiPod member',
    initials: 'SM',
    avatarUrl: null,
    profession: '',
    exam: '',
    relationship: 'none',
  };
}

export function postView(input: PostViewInput): FeedPostView {
  const { record, viewerId, people, links } = input;
  const isMine = record.authorId === viewerId;
  const durationSeconds = record.durationSeconds ?? 0;
  const startMs = record.trimStartMs ?? 0;
  return {
    id: record.id,
    kind: record.kind === 'REEL' ? 'reel' : 'post',
    author: people.get(record.authorId) ?? unknownPerson(record.authorId),
    caption: record.text,
    media: record.photos.map((photo) => ({
      id: photo.id,
      kind: photo.kind === 'VIDEO' ? 'video' : 'photo',
      url: link(links, photo.fileKey),
      posterUrl: link(links, photo.posterKey),
      alt: photo.description ?? '',
      width: photo.width,
      height: photo.height,
      durationSeconds: photo.durationSeconds,
    })),
    video:
      record.kind === 'REEL'
        ? {
            url: link(links, record.videoKey),
            posterUrl: link(links, record.posterKey),
            contentType: record.videoContentType ?? 'video/mp4',
            startMs,
            endMs: record.trimEndMs ?? startMs + durationSeconds * 1000,
            durationSeconds,
          }
        : null,
    aspect: isAspect(record.aspect) ? record.aspect : 'original',
    audience: AUDIENCE[record.audience],
    exams: record.exams.map(({ examId }) => ({
      id: examId,
      name: input.examNames.get(examId) ?? examId,
    })),
    postedAt: (record.publishedAt ?? record.createdAt).toISOString(),
    likeCount: record._count.likes,
    isLiked: record.likes.length > 0,
    likedBy: input.likedById ? (people.get(input.likedById) ?? null) : null,
    commentCount: record._count.comments,
    shareCount: record.shareCount,
    isSaved: record.saves.length > 0,
    isEdited: record.editedAt !== null,
    commentsOff: record.commentsOff,
    isSeen: record.kind !== 'REEL' || isMine || record.reelViews.length > 0,
    status: isMine ? STATUS[record.status] : 'live',
    moderation:
      isMine &&
      (record.status === 'REMOVED' || record.status === 'HIDDEN') &&
      record.moderationReason &&
      record.moderatedAt
        ? { reason: record.moderationReason, at: record.moderatedAt.toISOString() }
        : null,
    previewComments: input.previewComments,
  };
}

/** What a comment needs to be shown to one viewer. */
export function commentInclude(viewerId: string) {
  return {
    likes: { where: { userId: viewerId }, select: { userId: true } },
    _count: { select: { likes: true } },
  } as const satisfies Prisma.FeedCommentInclude;
}

export type CommentRecord = Prisma.FeedCommentGetPayload<{
  include: ReturnType<typeof commentInclude>;
}>;

export function commentView(
  record: CommentRecord,
  viewerId: string,
  postAuthorId: string,
  people: PeopleMap,
  replies: readonly FeedCommentView[] = [],
): FeedCommentView {
  const isMine = record.authorId === viewerId;
  return {
    id: record.id,
    author: people.get(record.authorId) ?? unknownPerson(record.authorId),
    text: record.text,
    createdAt: record.createdAt.toISOString(),
    likeCount: record._count.likes,
    isLiked: record.likes.length > 0,
    isMine,
    canDelete: isMine || postAuthorId === viewerId,
    replies,
  };
}
