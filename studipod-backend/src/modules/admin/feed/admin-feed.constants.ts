import type {
  FeedActivityArea,
  FeedDecisionKind,
  FeedItemStatus,
  FeedPostCategory,
} from '../../../database/prisma/generated/client';

// Rules, words and names for admin Feed (Sidebar › Feed). Numbers and wording here are what
// the admin dashboard shows, so keep them in step with it.

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const FEED_RULES = {
  /** A report is due this long after the first open report on the item. */
  reportDueHours: 4,
  hourMs: HOUR_MS,
  dayMs: DAY_MS,
  /** Lengths offered for a pause on posting. */
  pauseDays: [3, 7, 14, 30] as const,
  /** "Remove and pause posting" pauses for this many days. */
  decisionPauseDays: 7,
  /** The latest a pause can be moved to. */
  maxPauseDays: 365,
  reasonMin: 1,
  reasonMax: 500,
  searchMaxLength: 100,
  defaultPageSize: 8,
  maxPageSize: 50,
  /** Activity is kept and listed for 12 months. */
  activityDays: 365,
  /** Emailed codes: the same rules as Moderation. */
  codeLength: 6,
  codeTtlMs: 10 * MINUTE_MS,
  resendCooldownMs: MINUTE_MS,
  maxResends: 3,
  maxCodeAttempts: 5,
  challengeTtlMs: 30 * MINUTE_MS,
} as const;

export type PauseDays = (typeof FEED_RULES.pauseDays)[number];

export const FEED_ERROR_CODES = {
  notFound: 'feed.not_found',
  invalidState: 'feed.invalid_state',
  alreadyDecided: 'feed.already_decided',
  notAllowed: 'feed.not_allowed',
} as const;

export const FEED_AUDIT = {
  changed: 'admin.feed.changed',
  decided: 'admin.feed.decided',
  postingPaused: 'admin.feed.posting_paused',
  pauseChanged: 'admin.feed.pause_changed',
  postingRestored: 'admin.feed.posting_restored',
  codeSent: 'admin.feed.code_sent',
  codeFailed: 'admin.feed.code_failed',
} as const;

/** API names for what the database stores. */
export const CONTENT_KINDS = ['post', 'reel'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const CONTENT_STATUSES = ['live', 'reported', 'hidden', 'removed'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const COMMENT_STATUSES = ['live', 'reported', 'removed'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];
export const PHOTO_STATUSES = ['live', 'reported', 'removed'] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];
export const COLLECTION_STATUSES = ['live', 'reported', 'removed'] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];
/** Stories also run out (expired) 24 hours after they are shared. */
export const STORY_STATUSES = ['live', 'reported', 'removed', 'expired'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];
export const ACCESS_STATUSES = ['paused', 'ended', 'restoredEarly'] as const;
export type AccessStatus = (typeof ACCESS_STATUSES)[number];

export const CONTENT_TABS = ['all', 'reported', 'hidden', 'removed'] as const;
export type ContentTab = (typeof CONTENT_TABS)[number];
export const COMMENT_TABS = ['all', 'reported', 'removed'] as const;
export type CommentTab = (typeof COMMENT_TABS)[number];
export const PHOTO_TABS = ['all', 'reported', 'noDescription', 'removed'] as const;
export type PhotoTab = (typeof PHOTO_TABS)[number];
export const COLLECTION_TABS = ['all', 'reported', 'removed'] as const;
export type CollectionTab = (typeof COLLECTION_TABS)[number];
export const STORY_TABS = ['all', 'reported', 'removed'] as const;
export type StoryTab = (typeof STORY_TABS)[number];
export const ACCESS_TABS = ['paused', 'ended'] as const;
export type AccessTab = (typeof ACCESS_TABS)[number];
export const ACTIVITY_TABS = [
  'all',
  'posts',
  'reels',
  'comments',
  'photos',
  'collections',
  'stories',
  'access',
] as const;
export type ActivityTab = (typeof ACTIVITY_TABS)[number];

export const POSTED_RANGES = ['any', 'day', 'week', 'month'] as const;
export type PostedRange = (typeof POSTED_RANGES)[number];
export const POSTED_DAYS: Record<Exclude<PostedRange, 'any'>, number> = {
  day: 1,
  week: 7,
  month: 30,
};
export const ENDS_RANGES = ['any', 'week', 'month'] as const;
export type EndsRange = (typeof ENDS_RANGES)[number];
export const ENDS_DAYS: Record<Exclude<EndsRange, 'any'>, number> = { week: 7, month: 30 };
export const WHEN_RANGES = ['week', 'month', 'year'] as const;
export type WhenRange = (typeof WHEN_RANGES)[number];
export const WHEN_DAYS: Record<WhenRange, number> = { week: 7, month: 30, year: 365 };

export const CATEGORY_LABELS: Record<FeedPostCategory, string> = {
  QUESTION: 'Question',
  NOTES: 'Notes',
  WIN: 'Win',
  TIP: 'Tip',
};

export const DECISION_KINDS = ['remove', 'removeAndPause', 'hide', 'dismiss'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];
export const DECISION_TO_DB: Record<DecisionKind, FeedDecisionKind> = {
  remove: 'REMOVE',
  removeAndPause: 'REMOVE_AND_PAUSE',
  hide: 'HIDE',
  dismiss: 'DISMISS',
};
export const DECISION_FROM_DB: Record<FeedDecisionKind, DecisionKind> = {
  REMOVE: 'remove',
  REMOVE_AND_PAUSE: 'removeAndPause',
  HIDE: 'hide',
  DISMISS: 'dismiss',
};

/** "Remove post and pause posting for 7 days". */
export function decisionLabel(kind: DecisionKind, noun: string): string {
  switch (kind) {
    case 'remove':
      return `Remove ${noun}`;
    case 'removeAndPause':
      return `Remove ${noun} and pause posting for ${FEED_RULES.decisionPauseDays} days`;
    case 'hide':
      return `Hide ${noun}`;
    case 'dismiss':
      return 'Dismiss reports';
  }
}

/** Which decisions each kind of item can get. */
export const DECISIONS_FOR: Record<'post' | 'reel' | 'comment' | 'photo', readonly DecisionKind[]> =
  {
    post: ['removeAndPause', 'remove', 'hide', 'dismiss'],
    reel: ['remove', 'removeAndPause', 'hide', 'dismiss'],
    comment: ['remove', 'removeAndPause', 'dismiss'],
    photo: ['remove', 'dismiss'],
  };

export const AREA_FROM_DB: Record<FeedActivityArea, ActivityTab> = {
  POSTS: 'posts',
  REELS: 'reels',
  COMMENTS: 'comments',
  PHOTOS: 'photos',
  ACCESS: 'access',
  COLLECTIONS: 'collections',
  STORIES: 'stories',
};

export const STATUS_LIVE: FeedItemStatus = 'LIVE';

/** POST-3121, REEL-2207, COMMENT-8841, PHOTO-5530, COLLECTION-42, STORY-12. */
export function itemNumber(
  prefix: 'POST' | 'REEL' | 'COMMENT' | 'PHOTO' | 'COLLECTION' | 'STORY',
  number: number,
): string {
  return `${prefix}-${number}`;
}

/** The number in "POST-3121", "post 3121", "COLLECTION-42", "STORY-12" or "3121", or null. */
export function numberIn(text: string): number | null {
  const match = /^(?:(?:post|reel|comment|photo|collection|story)[-\s]?)?(\d{1,9})$/i.exec(
    text.trim(),
  );
  return match ? Number(match[1]) : null;
}

/** "0:58", "1:05:00". */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
