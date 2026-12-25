import { useSessionStore } from '@/stores/session-store';

import { ME_ID } from '../lib/sample-feed';
import type {
  AspectRatio,
  FeedComment,
  FeedMedia,
  FeedPerson,
  FeedPost,
  FeedReel,
  FeedTone,
  PostStatus,
} from '../lib/types';
import type { ApiComment, ApiPerson, ApiPost } from './contract';
import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';

/**
 * Turns Feed API views into what the screens show (lib/types.ts). The signed-in candidate is
 * always `me` (ME_ID) on screen, as in the sample, so every "is it mine" check works the same;
 * apiId turns it back into their real id for requests.
 */

const TONES: readonly FeedTone[] = [
  'blue',
  'brand',
  'green',
  'rose',
  'amber',
  'navy',
  'slate',
  'violet',
  'teal',
  'pink',
  'royal',
  'crimson',
  'cyan',
];

/** The same initials colour for the same person on every screen. */
export function toneFor(id: string): FeedTone {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length]!;
}

function myId(): string | undefined {
  return useSessionStore.getState().session?.candidate.id;
}

/** The id shown on screen: `me` for the signed-in candidate. */
export function screenId(id: string): string {
  return id === myId() ? ME_ID : id;
}

/** The id a request needs: the candidate's real id for `me`. */
export function apiId(id: string): string {
  return id === ME_ID ? (myId() ?? id) : id;
}

export function toPerson(view: ApiPerson): FeedPerson {
  const id = view.relationship === 'you' ? ME_ID : screenId(view.id);
  return {
    id,
    name: view.fullName,
    initials: view.initials,
    tone: toneFor(view.id),
    profession: view.profession,
    exam: view.exam,
    bio: '',
    location: '',
    joined: '',
    relationship: id === ME_ID ? 'you' : view.relationship,
    postCount: 0,
    followerCount: 0,
    followingCount: 0,
    photoUrl: view.avatarUrl,
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Just now", "5 mins ago", "2 hours ago", "Yesterday", "3 days ago", or "25 November". */
export function agoText(iso: string, now: number = Date.now()): string {
  const elapsed = Math.max(0, now - new Date(iso).getTime());
  if (elapsed < MINUTE) return 'Just now';
  if (elapsed < HOUR) {
    const minutes = Math.floor(elapsed / MINUTE);
    return minutes === 1 ? 'a minute ago' : `${minutes} mins ago`;
  }
  if (elapsed < DAY) {
    const hours = Math.floor(elapsed / HOUR);
    return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
  }
  if (elapsed < 2 * DAY) return 'Yesterday';
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)} days ago`;
  return (
    numericDay(localDayParts(new Date(iso)), { withYear: false }) ??
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(iso))
  );
}

/** Comment times as the panels expect them: "now", "45m", "2h", "3d", "2w". */
export function agoShort(iso: string, now: number = Date.now()): string {
  const elapsed = Math.max(0, now - new Date(iso).getTime());
  if (elapsed < MINUTE) return 'now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h`;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)}d`;
  return `${Math.floor(elapsed / (7 * DAY))}w`;
}

/** "0:42", "1:04". */
export function durationText(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** How long a reel plays: its trimmed part, or the length the server stored. */
function reelSeconds(video: ApiPost['video']): number | null {
  if (!video) return null;
  const trimmed = (video.endMs - video.startMs) / 1000;
  return trimmed > 0 ? trimmed : video.durationSeconds;
}

const ASPECTS: ReadonlyArray<readonly [AspectRatio, number]> = [
  ['1:1', 1],
  ['4:5', 0.8],
  ['16:9', 16 / 9],
];

function aspectOf(view: ApiPost): AspectRatio {
  if (view.aspect !== 'original') return view.aspect;
  const first = view.media[0];
  if (!first?.width || !first.height) return '4:5';
  const ratio = first.width / first.height;
  return ASPECTS.reduce((best, entry) =>
    Math.abs(entry[1] - ratio) < Math.abs(best[1] - ratio) ? entry : best,
  )[0];
}

export function toComment(view: ApiComment): FeedComment {
  return {
    id: view.id,
    authorId: view.author.relationship === 'you' ? ME_ID : screenId(view.author.id),
    text: view.text,
    ago: agoShort(view.createdAt),
    likeCount: view.likeCount,
    isLikedByYou: view.isLiked,
    canDelete: view.canDelete,
    ...(view.replies.length ? { replies: view.replies.map(toComment) } : {}),
  };
}

/** Everyone a post or comment names, for the cache. */
export function peopleIn(views: readonly ApiPost[]): FeedPerson[] {
  const people: ApiPerson[] = [];
  const addComment = (comment: ApiComment) => {
    people.push(comment.author);
    comment.replies.forEach(addComment);
  };
  for (const view of views) {
    people.push(view.author);
    if (view.likedBy) people.push(view.likedBy);
    view.previewComments.forEach(addComment);
  }
  return people.map(toPerson);
}

export function peopleInComments(comments: readonly ApiComment[]): FeedPerson[] {
  const people: FeedPerson[] = [];
  const add = (comment: ApiComment) => {
    people.push(toPerson(comment.author));
    comment.replies.forEach(add);
  };
  comments.forEach(add);
  return people;
}

function mediaOf(view: ApiPost): FeedMedia[] {
  if (view.kind === 'reel' && view.video) {
    return [
      {
        id: view.id,
        kind: 'video',
        poster: view.video.posterUrl ?? '',
        ...(view.video.url ? { src: view.video.url } : {}),
        alt: view.caption,
        duration: durationText(reelSeconds(view.video)),
        isReel: true,
        startMs: view.video.startMs,
        endMs: view.video.endMs,
      },
    ];
  }
  return view.media.map((media): FeedMedia =>
    media.kind === 'video'
      ? {
          id: media.id,
          kind: 'video',
          poster: media.posterUrl ?? '',
          ...(media.url ? { src: media.url } : {}),
          alt: media.alt,
          duration: durationText(media.durationSeconds),
        }
      : { id: media.id, kind: 'photo', src: media.url ?? '', alt: media.alt },
  );
}

const statusOf = (view: ApiPost): PostStatus => view.status;

/** A post or reel as a Feed card (reels show as a video with the Reel badge). */
export function toPost(view: ApiPost): FeedPost {
  return {
    id: view.id,
    authorId: view.author.relationship === 'you' ? ME_ID : screenId(view.author.id),
    caption: view.caption,
    media: mediaOf(view),
    aspect: aspectOf(view),
    audience: view.audience,
    ago: agoText(view.postedAt),
    postedAt: view.postedAt,
    likeCount: view.likeCount,
    isLikedByYou: view.isLiked,
    ...(view.likedBy ? { likedById: screenId(view.likedBy.id) } : {}),
    commentCount: view.commentCount,
    shareCount: view.shareCount,
    comments: view.previewComments.map(toComment),
    isEdited: view.isEdited || undefined,
    areCommentsOff: view.commentsOff || undefined,
    status: statusOf(view),
    exams: view.exams.map((exam) => exam.name),
    isSavedByYou: view.isSaved,
    ...(view.moderation ? { moderationReason: view.moderation.reason } : {}),
  };
}

/** A reel for the Reels page and Partner reels. */
export function toReel(view: ApiPost): FeedReel {
  return {
    id: view.id,
    authorId: view.author.relationship === 'you' ? ME_ID : screenId(view.author.id),
    poster: view.video?.posterUrl ?? view.media[0]?.posterUrl ?? '',
    ...(view.video?.url ? { src: view.video.url } : {}),
    startMs: view.video?.startMs ?? 0,
    endMs: view.video?.endMs ?? (view.video?.durationSeconds ?? 30) * 1000,
    alt: view.caption,
    caption: view.caption,
    duration: durationText(reelSeconds(view.video)),
    likeCount: view.likeCount,
    commentCount: view.commentCount,
    shareCount: view.shareCount,
    comments: view.previewComments.map(toComment),
    ago: agoText(view.postedAt),
    postedAt: view.postedAt,
    isNew: !view.isSeen,
    isLikedByYou: view.isLiked,
    isSavedByYou: view.isSaved,
    areCommentsOff: view.commentsOff || undefined,
    status: statusOf(view),
    audience: view.audience,
    exams: view.exams.map((exam) => exam.name),
  };
}
