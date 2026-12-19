import { isFeedLive } from '../../api';
import { ME_ID, MY_EXAMS } from '../../lib/sample-feed';
import type { AspectRatio, Audience, FeedMedia, FeedPost } from '../../lib/types';

/**
 * New post and New reel rules (design 20B · Feed, sections "6 · New post" and "4 · Creating
 * posts and reels"). Pure helpers only, so every rule can be checked without a screen.
 * With the API, files upload as soon as they are added (use-post-draft, live-upload); on the
 * sample they stay on this device as object URLs.
 */

export const MAX_MEDIA = 10;
export const CAPTION_MAX = 2_000;
export const ALT_MAX = 250;
export const REEL_MAX_SECONDS = 90;
export const REEL_MIN_SECONDS = 1;

const MB = 1024 * 1024;
export const PHOTO_MAX_BYTES = 50 * MB;
export const VIDEO_MAX_BYTES = 100 * MB;

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime'] as const;
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',');
export const VIDEO_ACCEPT = VIDEO_TYPES.join(',');
export const MEDIA_ACCEPT = `${PHOTO_ACCEPT},${VIDEO_ACCEPT}`;

export type MediaKind = 'photo' | 'video';

/** How far a photo is moved (object position, 0 to 100) and zoomed (1 to 3) in Crop and size. */
export type Crop = { x: number; y: number; zoom: number };
export const DEFAULT_CROP: Crop = { x: 50, y: 50, zoom: 1 };
export const MAX_ZOOM = 3;

/** `tooBig` files stay in the post, outlined red, until they are removed. */
export type DraftMediaStatus = 'ready' | 'uploading' | 'failed' | 'tooBig';

export type DraftMedia = {
  id: string;
  kind: MediaKind;
  /** The photo, or the video file. */
  src: string;
  /** A video's first frame, once it has been read. */
  poster?: string;
  /** A video's length ("0:42"). */
  duration?: string;
  alt: string;
  sizeBytes: number;
  status: DraftMediaStatus;
  /** 0 to 100 while uploading. */
  progress: number;
  /** Uploading, with every byte sent: the server is checking and saving it ("Finishing"). */
  isFinishing?: boolean;
  /** Uploading, but a video is still being made smaller on this device ("Preparing"). */
  isPreparing?: boolean;
  /** Made with `URL.createObjectURL`, so it must be revoked when no longer shown. */
  isObjectUrl: boolean;
  /** Natural width / height, once known (for "Original"). */
  ratio?: number;
  crop: Crop;
  /** The chosen file, kept to upload it (again, after Retry). */
  file?: File;
  /** The API's id for the uploaded file, once it has finished uploading. */
  uploadId?: string;
};

export type AspectChoice = 'original' | AspectRatio;

export type AudienceChoice = { audience: Audience; exams: readonly string[] };

/**
 * The sample's exams. With the API no exams are named up front: an empty list means your
 * first exam (summariseAudience, and sharing sends your first exam's id).
 */
const DEFAULT_EXAMS: readonly string[] = isFeedLive() ? [] : MY_EXAMS.slice(0, 1);

/** Exam candidates of your first exam: the default for a new post. */
export const DEFAULT_POST_AUDIENCE: AudienceChoice = {
  audience: 'exam',
  exams: DEFAULT_EXAMS,
};
/** Reels start with your study partners, as in the design. */
export const DEFAULT_REEL_AUDIENCE: AudienceChoice = {
  audience: 'partners',
  exams: DEFAULT_EXAMS,
};

/** Candidates preparing for each sample exam (Choose exams). */
const EXAM_CANDIDATES: Readonly<Record<string, number>> = {
  'Final FRCA': 1_240,
  'Primary FRCA': 2_310,
  'MRCP Part 1': 3_880,
  'MRCS Part A': 2_105,
  'PLAB 1': 5_420,
  'USMLE Step 1': 8_960,
  'AWS Solutions Architect': 1_870,
};

/** The sample's candidates per exam; the API doesn't say, so none show with it. */
export function examCandidates(exam: string): number | undefined {
  return isFeedLive() ? undefined : EXAM_CANDIDATES[exam];
}

export function mediaKindOf(type: string): MediaKind | null {
  if ((PHOTO_TYPES as readonly string[]).includes(type)) return 'photo';
  if ((VIDEO_TYPES as readonly string[]).includes(type)) return 'video';
  return null;
}

export function isTooBig(kind: MediaKind, bytes: number): boolean {
  return bytes > (kind === 'photo' ? PHOTO_MAX_BYTES : VIDEO_MAX_BYTES);
}

/** "14 MB" (whole megabytes, at least 1). */
export function megabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / MB))} MB`;
}

/** "0:42", "1:30". */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const ASPECT_VALUES: ReadonlyArray<readonly [AspectRatio, number]> = [
  ['1:1', 1],
  ['4:5', 4 / 5],
  ['16:9', 16 / 9],
];

/** The supported size closest to a photo's own shape ("Original"). */
export function nearestAspect(ratio: number | undefined): AspectRatio {
  if (!ratio || !Number.isFinite(ratio)) return '4:5';
  return ASPECT_VALUES.reduce((best, entry) =>
    Math.abs(Math.log(entry[1] / ratio)) < Math.abs(Math.log(best[1] / ratio)) ? entry : best,
  )[0];
}

export function resolveAspect(choice: AspectChoice, media: readonly DraftMedia[]): AspectRatio {
  return choice === 'original' ? nearestAspect(media[0]?.ratio) : choice;
}

/** Moves one item to a new index, returning a new list. */
export function moveItem<T>(list: readonly T[], from: number, to: number): readonly T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const rest = list.filter((_, index) => index !== from);
  return [...rest.slice(0, to), list[from] as T, ...rest.slice(to)];
}

/** Who sees the post, in the words the pill and footer use. */
export type AudienceSummary =
  | { type: 'oneExam'; exam: string }
  | { type: 'someExams'; exams: readonly string[] }
  | { type: 'allExams'; count: number }
  | { type: 'partners' }
  | { type: 'everyone' };

export function summariseAudience(
  choice: AudienceChoice,
  allExams: readonly string[] = MY_EXAMS,
): AudienceSummary {
  if (choice.audience === 'partners') return { type: 'partners' };
  if (choice.audience === 'everyone') return { type: 'everyone' };
  const exams = choice.exams.length > 0 ? choice.exams : allExams.slice(0, 1);
  // My exams not loaded yet (or none): say "My exams" rather than naming none.
  if (exams.length === 0) return { type: 'allExams', count: allExams.length };
  if (exams.length >= allExams.length && allExams.length > 1) {
    return { type: 'allExams', count: allExams.length };
  }
  if (exams.length === 1) return { type: 'oneExam', exam: exams[0] as string };
  return { type: 'someExams', exams };
}

/** "Final FRCA, Primary FRCA and MRCP Part 1". */
export function joinExams(exams: readonly string[]): string {
  return new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' }).format(exams);
}

/** What the message under the photos says. */
export type MediaMessage =
  | { type: 'wrongType'; name: string }
  | { type: 'limitReached' }
  | { type: 'tooBig'; index: number; kind: MediaKind; size: string }
  | { type: 'failed'; index: number; kind: MediaKind; id: string }
  | { type: 'uploading'; count: number }
  | { type: 'describeHint' }
  | null;

export type Notice = { type: 'wrongType'; name: string } | { type: 'limitReached' };

export function mediaMessage(media: readonly DraftMedia[], notice: Notice | null): MediaMessage {
  if (notice) return notice;
  const tooBig = media.findIndex((item) => item.status === 'tooBig');
  if (tooBig >= 0) {
    const item = media[tooBig] as DraftMedia;
    return { type: 'tooBig', index: tooBig + 1, kind: item.kind, size: megabytes(item.sizeBytes) };
  }
  const failed = media.findIndex((item) => item.status === 'failed');
  if (failed >= 0) {
    const item = media[failed] as DraftMedia;
    return { type: 'failed', index: failed + 1, kind: item.kind, id: item.id };
  }
  const uploading = media.filter((item) => item.status === 'uploading').length;
  if (uploading > 0) return { type: 'uploading', count: uploading };
  if (media.length >= MAX_MEDIA) return { type: 'limitReached' };
  if (media.length === 0) return null;
  return { type: 'describeHint' };
}

/**
 * Why Share is off, or null when the post can be shared. A post needs words, a photo or
 * video, or both: a caption on its own is a text post.
 */
export type ShareBlocker =
  | { type: 'empty' }
  | { type: 'uploading' }
  | { type: 'failed'; index: number }
  | { type: 'tooBig'; index: number };

export function shareBlocker(media: readonly DraftMedia[], caption: string): ShareBlocker | null {
  if (media.length === 0) return caption.trim() ? null : { type: 'empty' };
  const tooBig = media.findIndex((item) => item.status === 'tooBig');
  if (tooBig >= 0) return { type: 'tooBig', index: tooBig + 1 };
  const failed = media.findIndex((item) => item.status === 'failed');
  if (failed >= 0) return { type: 'failed', index: failed + 1 };
  if (media.some((item) => item.status === 'uploading')) return { type: 'uploading' };
  return null;
}

export function toFeedMedia(item: DraftMedia, fallbackPoster: string): FeedMedia {
  if (item.kind === 'photo') return { id: item.id, kind: 'photo', src: item.src, alt: item.alt };
  return {
    id: item.id,
    kind: 'video',
    poster: item.poster ?? fallbackPoster,
    alt: item.alt,
    duration: item.duration ?? '0:00',
  };
}

type PostFields = {
  id: string;
  caption: string;
  media: readonly FeedMedia[];
  aspect: AspectRatio;
  audience: AudienceChoice;
  areCommentsOff: boolean;
};

/** A new post of yours, as it appears at the top of the Feed. */
export function buildPost(fields: PostFields): FeedPost {
  return {
    id: fields.id,
    authorId: ME_ID,
    caption: fields.caption.trim(),
    media: fields.media,
    aspect: fields.aspect,
    audience: fields.audience.audience,
    exams: fields.audience.audience === 'exam' ? fields.audience.exams : undefined,
    ago: 'Just now',
    postedAt: new Date().toISOString(),
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    comments: [],
    areCommentsOff: fields.areCommentsOff || undefined,
    status: 'live',
  };
}

/** Your edited post: same likes and comments, new words and settings, marked "Edited". */
export function applyEdit(post: FeedPost, fields: Omit<PostFields, 'id'>): FeedPost {
  return {
    ...post,
    caption: fields.caption.trim(),
    media: fields.media,
    aspect: fields.aspect,
    audience: fields.audience.audience,
    exams: fields.audience.audience === 'exam' ? fields.audience.exams : undefined,
    areCommentsOff: fields.areCommentsOff || undefined,
    isEdited: true,
  };
}

let sequence = 0;
/** A local id for a new post or file. */
export function localId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence}`;
}
