import { vi } from 'vitest';

import { ApiError } from '@/lib/api/api-error';

import type {
  ApiComment,
  ApiPerson,
  ApiPost,
  ApiPostingStatus,
  FeedApi,
  NewPostInput,
  PostChanges,
  UploadOptions,
} from '@/features/feed/api';
import type { FeedComment, FeedPerson, FeedPost, FeedReel } from '@/features/feed/lib/types';

import {
  DISCOVER_REELS,
  FEED_PEOPLE,
  FEED_POSTS,
  FEED_REELS,
  ME_ID,
  MY_REELS,
  PARTNER_REEL_EXTRAS,
  REEL_MORE_COMMENTS,
  feedPerson,
} from '../../fixtures/feed/sample-feed';

const UNIT_MS = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 } as const;

/** "2h", "45m", "5 hours ago", "now" as a time that long ago. */
export function isoAgo(ago: string, now: number = Date.now()): string {
  const short = /^(\d+)([mhdw])$/.exec(ago);
  const long = /^(\d+) (min|hour|day|week)s? ago$/.exec(ago);
  const unit = short?.[2] ?? long?.[2]?.[0];
  const count = Number(short?.[1] ?? long?.[1] ?? 0);
  const elapsed = unit ? count * UNIT_MS[unit as keyof typeof UNIT_MS] : 0;
  return new Date(now - elapsed).toISOString();
}

/** "0:42" as seconds. */
function secondsOf(duration: string): number {
  const [minutes, seconds] = duration.split(':').map(Number);
  return (minutes ?? 0) * 60 + (seconds ?? 0);
}

export function toApiPerson(person: FeedPerson): ApiPerson {
  return {
    id: person.id,
    fullName: person.name,
    initials: person.initials,
    avatarUrl: person.photoUrl ?? null,
    profession: person.profession,
    exam: person.exam,
    relationship: person.id === ME_ID ? 'you' : person.relationship,
  };
}

export function toApiComment(comment: FeedComment): ApiComment {
  return {
    id: comment.id,
    author: toApiPerson(feedPerson(comment.authorId)),
    text: comment.text,
    createdAt: isoAgo(comment.ago),
    likeCount: comment.likeCount,
    isLiked: !!comment.isLikedByYou,
    isMine: comment.authorId === ME_ID,
    canDelete: comment.canDelete ?? comment.authorId === ME_ID,
    replies: (comment.replies ?? []).map(toApiComment),
  };
}

/** A test reel as the API sends it. */
export function toApiReel(reel: FeedReel): ApiPost {
  const seconds = secondsOf(reel.duration);
  return {
    id: reel.id,
    kind: 'reel',
    author: toApiPerson(feedPerson(reel.authorId)),
    caption: reel.caption,
    media: [],
    video: {
      url: reel.src ?? null,
      posterUrl: reel.poster,
      contentType: 'video/mp4',
      startMs: reel.startMs ?? 0,
      endMs: reel.endMs ?? seconds * 1000,
      durationSeconds: seconds,
    },
    aspect: 'original',
    audience: reel.audience ?? 'everyone',
    exams: (reel.exams ?? []).map((name) => ({ id: name, name })),
    postedAt: reel.postedAt ?? isoAgo(reel.ago),
    likeCount: reel.likeCount,
    isLiked: !!reel.isLikedByYou,
    likedBy: null,
    commentCount: reel.commentCount,
    shareCount: reel.shareCount,
    isSaved: !!reel.isSavedByYou,
    isEdited: false,
    commentsOff: !!reel.areCommentsOff,
    isSeen: !reel.isNew,
    status: reel.status ?? 'live',
    moderation: null,
    previewComments: [],
  } as ApiPost;
}

/** A test post as the API sends it. */
export function toApiPost(post: FeedPost): ApiPost {
  const reel = post.media[0]?.kind === 'video' && post.media[0].isReel ? post.media[0] : null;
  return {
    id: post.id,
    kind: reel ? 'reel' : 'post',
    author: toApiPerson(feedPerson(post.authorId)),
    caption: post.caption,
    media: reel
      ? []
      : post.media.map((media) => ({
          id: media.id,
          kind: media.kind,
          url: media.src ?? null,
          posterUrl: media.kind === 'video' ? media.poster : null,
          alt: media.alt,
          width: null,
          height: null,
          durationSeconds: media.kind === 'video' ? secondsOf(media.duration) : null,
        })),
    video: reel
      ? {
          url: reel.src ?? null,
          posterUrl: reel.poster,
          contentType: 'video/mp4',
          startMs: reel.startMs ?? 0,
          endMs: reel.endMs ?? secondsOf(reel.duration) * 1000,
          durationSeconds: secondsOf(reel.duration),
        }
      : null,
    aspect: post.aspect,
    audience: post.audience,
    exams: (post.exams ?? []).map((name) => ({ id: name, name })),
    postedAt: post.postedAt ?? isoAgo(post.ago),
    likeCount: post.likeCount,
    isLiked: !!post.isLikedByYou,
    likedBy: post.likedById ? toApiPerson(feedPerson(post.likedById)) : null,
    commentCount: post.commentCount,
    shareCount: post.shareCount,
    isSaved: !!post.isSavedByYou,
    isEdited: !!post.isEdited,
    commentsOff: !!post.areCommentsOff,
    isSeen: true,
    status: post.status ?? 'live',
    moderation: post.moderationReason ? { reason: post.moderationReason, at: isoAgo('1h') } : null,
    previewComments: post.comments.map(toApiComment),
  } as ApiPost;
}

/** Every comment a test reel has: the longer list, then the ones it carries. */
export function reelComments(reel: FeedReel): readonly FeedComment[] {
  if (reel.commentCount === 0) return [];
  return [...(REEL_MORE_COMMENTS[reel.id] ?? []), ...reel.comments];
}

/** Partner reels as before: yours first, then each partner with all their reels. */
export function partnerReelsOf(): FeedReel[] {
  const all = [...MY_REELS, ...FEED_REELS, ...PARTNER_REEL_EXTRAS];
  const authors = [ME_ID, ...new Set(FEED_REELS.map((reel) => reel.authorId))];
  return authors.flatMap((authorId) => all.filter((reel) => reel.authorId === authorId));
}

type Options = {
  /** The home Feed's posts (the test Feed's, by default). */
  home?: readonly FeedPost[];
  forYou?: readonly FeedReel[];
  partners?: readonly FeedReel[];
  /** What GET /feed/status answers: you may post, to these exams. */
  status?: ApiPostingStatus;
};

/** You may post, to the test exams. */
export const CAN_POST: ApiPostingStatus = {
  canPost: true,
  reason: null,
  pausedUntil: null,
  exams: [
    { id: 'final-frca', name: 'Final FRCA' },
    { id: 'primary-frca', name: 'Primary FRCA' },
    { id: 'fcai', name: 'FCAI' },
  ],
};

/**
 * A Feed API fake that serves the test reels and their comments, and answers likes, saves,
 * comments, reports and the like as the server would. Every method is a `vi.fn`.
 */
export function createFixtureFeedApi(options: Options = {}) {
  const forYou = options.forYou ?? DISCOVER_REELS;
  const partners = options.partners ?? partnerReelsOf().filter((reel) => reel.authorId !== ME_ID);
  const every = [...forYou, ...partners, ...MY_REELS];
  // The first list a reel is in wins (a test may change a reel in For you).
  const byId = new Map([...every].reverse().map((reel) => [reel.id, reel]));
  let commentCount = 0;
  // Comments added and deleted in this test, so the lists the app loads again match.
  const added = new Map<string, ApiComment[]>();
  const deleted = new Set<string>();
  const page = (reels: readonly FeedReel[]) => ({ items: reels.map(toApiReel), nextCursor: null });
  const groupsOf = (reels: readonly FeedReel[]) => {
    const authors = [...new Set(reels.map((reel) => reel.authorId))];
    return authors.map((authorId) => {
      const own = reels.filter((reel) => reel.authorId === authorId);
      return {
        person: toApiPerson(feedPerson(authorId)),
        reels: own.map(toApiReel),
        hasUnseen: own.some((reel) => reel.isNew),
      };
    });
  };
  let uploadCount = 0;
  let postCount = 0;
  const status = options.status ?? CAN_POST;
  const examsOf = (ids: readonly string[]) => status.exams.filter((exam) => ids.includes(exam.id));
  const me = () => toApiPerson(feedPerson(ME_ID));
  const posts = new Map<string, ApiPost>();
  const api = {
    status: vi.fn(() => Promise.resolve(status)),
    home: vi.fn(() =>
      Promise.resolve({ items: (options.home ?? FEED_POSTS).map(toApiPost), nextCursor: null }),
    ),
    newCount: vi.fn(() => Promise.resolve({ count: 0 })),
    profile: vi.fn((personId: string) => {
      const person = FEED_PEOPLE.find((entry) => entry.id === personId);
      if (!person) {
        return Promise.reject(
          new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' }),
        );
      }
      return Promise.resolve({
        person: toApiPerson(person),
        postCount: FEED_POSTS.filter((post) => post.authorId === personId).length,
        followerCount: person.followerCount,
        followingCount: person.followingCount,
        hasUnseenReel: false,
        isMuted: false,
        isUnfollowed: false,
        followedBy: [],
        followedByCount: 0,
        joinedAt: person.joined,
      });
    }),
    personPosts: vi.fn((personId: string) =>
      Promise.resolve({
        items: FEED_POSTS.filter((post) => post.authorId === personId).map(toApiPost),
        nextCursor: null,
      }),
    ),
    connections: vi.fn(() => Promise.resolve({ items: [], total: 0, page: 1, pageSize: 20 })),
    upload: vi.fn((file: Blob, _name: string, upload?: UploadOptions) => {
      uploadCount += 1;
      upload?.onProgress?.(1);
      return Promise.resolve({
        id: `upload-${uploadCount}`,
        kind: file.type.startsWith('video/') ? ('video' as const) : ('photo' as const),
        url: `https://files.example.test/upload-${uploadCount}`,
        posterUrl: null,
        width: 1080,
        height: 1080,
        durationSeconds: null,
        sizeBytes: file.size,
      });
    }),
    createPost: vi.fn((input: NewPostInput) => {
      postCount += 1;
      const view: ApiPost = {
        ...toApiReel(DISCOVER_REELS[0]!),
        id: `new-post-${postCount}`,
        kind: 'post',
        author: me(),
        caption: input.caption,
        media: input.media.map((item, index) => ({
          id: `${item.uploadId}-media-${index}`,
          kind: 'photo',
          url: `https://files.example.test/${item.uploadId}`,
          posterUrl: null,
          alt: item.alt,
          width: 1080,
          height: 1080,
          durationSeconds: null,
        })),
        video: null,
        aspect: input.aspect,
        audience: input.audience,
        exams: examsOf(input.examIds),
        postedAt: new Date().toISOString(),
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        commentsOff: input.commentsOff,
        isSeen: true,
      } as ApiPost;
      posts.set(view.id, view);
      return Promise.resolve(view);
    }),
    updatePost: vi.fn((id: string, changes: PostChanges) => {
      const before = posts.get(id) ?? {
        ...toApiReel(DISCOVER_REELS[0]!),
        id,
        kind: 'post',
        author: me(),
        video: null,
      };
      const view = {
        ...before,
        ...(changes.caption !== undefined ? { caption: changes.caption } : {}),
        ...(changes.commentsOff !== undefined ? { commentsOff: changes.commentsOff } : {}),
        isEdited: true,
      } as ApiPost;
      posts.set(id, view);
      return Promise.resolve(view);
    }),
    reels: vi.fn((tab: 'forYou' | 'partners') =>
      Promise.resolve(page(tab === 'forYou' ? forYou : partners)),
    ),
    partnerReels: vi.fn(() =>
      Promise.resolve({ mine: MY_REELS.map(toApiReel), groups: groupsOf(partners) }),
    ),
    post: vi.fn((id: string) => {
      const reel = byId.get(id);
      return reel ? Promise.resolve(toApiReel(reel)) : Promise.reject(new Error('Not found'));
    }),
    comments: vi.fn((id: string) => {
      const reel = byId.get(id);
      const items = [
        ...(reel ? reelComments(reel).map(toApiComment) : []),
        ...(added.get(id) ?? []),
      ]
        .filter((comment) => !deleted.has(comment.id))
        .map((comment) => ({
          ...comment,
          replies: comment.replies.filter((reply) => !deleted.has(reply.id)),
        }));
      const shown = items.reduce((total, comment) => total + 1 + comment.replies.length, 0);
      const total = Math.max(reel?.commentCount ?? 0, shown) + (added.get(id)?.length ?? 0);
      return Promise.resolve({ items, nextCursor: null, total });
    }),
    addComment: vi.fn((postId: string, text: string, parentId?: string) => {
      commentCount += 1;
      const comment = toApiComment({
        id: `new-comment-${commentCount}`,
        authorId: ME_ID,
        text,
        ago: 'now',
        likeCount: 0,
      });
      if (!parentId) added.set(postId, [...(added.get(postId) ?? []), comment]);
      return Promise.resolve(comment);
    }),
    deleteComment: vi.fn((commentId: string) => {
      deleted.add(commentId);
      return Promise.resolve();
    }),
    likeComment: vi.fn((_id: string, isLiked: boolean) =>
      Promise.resolve({ isLiked, likeCount: isLiked ? 1 : 0 }),
    ),
    like: vi.fn((id: string, isLiked: boolean) => {
      const base = byId.get(id)?.likeCount ?? 0;
      return Promise.resolve({ isLiked, likeCount: base + (isLiked ? 1 : 0) });
    }),
    save: vi.fn((_id: string, isSaved: boolean) => Promise.resolve({ isSaved })),
    share: vi.fn((id: string) =>
      Promise.resolve({ shareCount: (byId.get(id)?.shareCount ?? 0) + 1 }),
    ),
    seen: vi.fn(() => Promise.resolve()),
    dismiss: vi.fn(() => Promise.resolve()),
    undismiss: vi.fn(() => Promise.resolve()),
    report: vi.fn(() => Promise.resolve()),
    mute: vi.fn(() => Promise.resolve()),
    unfollow: vi.fn(() => Promise.resolve()),
    mutes: vi.fn(() => Promise.resolve({ items: [] })),
  };
  return api as typeof api & FeedApi;
}

/** The test partner reels in groups: yours first, then each partner with all their reels. */
export function partnerReelGroups(): { person: FeedPerson; reels: readonly FeedReel[] }[] {
  const reels = partnerReelsOf();
  const authors = [...new Set(reels.map((reel) => reel.authorId))];
  return authors.map((authorId) => ({
    person: feedPerson(authorId),
    reels: reels.filter((reel) => reel.authorId === authorId),
  }));
}
