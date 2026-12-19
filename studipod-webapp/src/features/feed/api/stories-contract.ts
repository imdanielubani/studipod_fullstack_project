import type { ApiPerson, FeedReportReason } from './contract';

/**
 * Stories of studipod-backend (`/v1/feed/stories`, `/v1/feed/people/:id/stories`): one photo
 * or short video shared with study partners for 24 hours, separate from posts and reels. Only
 * study partners (and the owner) ever see them, never across a block.
 */

export const STORY_RULES = {
  /** A story shows this long after it is shared. */
  lifetimeMs: 24 * 60 * 60 * 1000,
  /** Optional words over the photo or video. */
  textMax: 200,
  /** Videos in a story: up to this long. */
  videoMaxSeconds: 60,
  /** A photo shows this long before the next story. */
  photoMs: 5000,
} as const;

export const STORY_ERROR_CODES = {
  notFound: 'feed.not_found',
  notAllowed: 'feed.not_allowed',
  tooManyStories: 'feed.too_many_stories',
  videoTooLong: 'feed.video_too_long',
  uploadNotFound: 'feed.upload_not_found',
  emailNotVerified: 'feed.email_not_verified',
  postingPaused: 'feed.posting_paused',
} as const;

export type ApiStory = {
  id: string;
  ownerId: string;
  kind: 'photo' | 'video';
  /** Signed and short-lived; null when files can't be shown. */
  url: string | null;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  /** Empty when there are none. */
  text: string;
  postedAt: string;
  expiresAt: string;
  /** The viewer opened it (always true on their own). */
  isSeen: boolean;
  isMine: boolean;
  /** Your own stories only: how many partners opened it. */
  viewerCount: number | null;
};

export type ApiStoryTrayEntry = {
  person: ApiPerson;
  storyCount: number;
  hasUnseen: boolean;
  latestAt: string | null;
};

export type ApiStoryTray = {
  /** "Your story", always first, even with no stories. */
  mine: ApiStoryTrayEntry;
  /** Partners with stories: unseen first, then newest first. */
  people: ApiStoryTrayEntry[];
};

export type ApiPersonStories = {
  person: ApiPerson;
  /** Oldest first, the order they play in. */
  stories: ApiStory[];
};

export type ApiStoryViewers = {
  items: { person: ApiPerson; viewedAt: string }[];
  total: number;
  nextCursor: string | null;
};

export type NewStoryInput = { uploadId: string; text?: string };

export type StoryReport = { reason: FeedReportReason; note?: string };

export type StoriesApi = {
  tray: () => Promise<ApiStoryTray>;
  /** A partner's (or your own) stories; 404 for anyone else. */
  personStories: (personId: string) => Promise<ApiPersonStories>;
  create: (input: NewStoryInput) => Promise<ApiStory>;
  remove: (id: string) => Promise<void>;
  markViewed: (id: string) => Promise<void>;
  viewers: (id: string, cursor?: string) => Promise<ApiStoryViewers>;
  /** `POST /v1/feed/reports` with type `story`. Your own: 403; gone or not a partner: 404. */
  report: (id: string, report: StoryReport) => Promise<void>;
};
