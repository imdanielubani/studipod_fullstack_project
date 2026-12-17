/**
 * Feed moderation: posts, reels, comments and photos candidates share in the feed, who may
 * post, and every action an administrator took. The screens run on local sample data until
 * the feed endpoints exist; these shapes are what the screens need from them.
 */

/** A candidate as the feed shows them to an administrator. */
export type FeedPerson = {
  id: string;
  fullName: string;
  email: string;
  /** The exam they prepare for ("Final FRCA"). */
  exam: string;
  /** "Medical doctor". */
  profession: string;
  /** "Oct 2026". */
  joined: string;
  earlierReports: number;
  posts: number;
};

/** Who did something to an item, when and why. */
export type FeedModeration = { by: string; at: string; reason: string };

/** Reports on an item: the people who reported it are never shown. */
export type FeedReport = {
  /** "Sharing questions from a live exam". */
  reason: string;
  firstAt: string;
  dueAt: string;
  /** What the people reporting wrote, newest first. */
  notes: ReadonlyArray<string>;
};

/** A line in an item's history. */
export type FeedHistoryEntry = { at: string; title: string; detail: string };

/** What was decided on a reported item. */
export type FeedDecision = {
  kind: DecisionKind;
  label: string;
  reason: string;
  by: string;
  at: string;
  toldAuthor: boolean;
};

export type DecisionKind = 'remove' | 'removeAndPause' | 'hide' | 'dismiss';

/** Posts and reels share one shape. */
export type ContentKind = 'post' | 'reel';
export type ContentStatus = 'live' | 'reported' | 'held' | 'hidden' | 'removed';
export type PostCategory = 'Question' | 'Notes' | 'Win' | 'Tip';

export type ContentItem = {
  id: string;
  kind: ContentKind;
  /** "POST-3121", "REEL-2207". */
  number: string;
  text: string;
  /** Posts only. */
  category: PostCategory | null;
  photoCount: number;
  /** Reels only: "0:58". */
  duration: string | null;
  author: FeedPerson;
  /** An exam name, or "Everyone". */
  sharedWith: string;
  postedAt: string;
  reports: number;
  report: FeedReport | null;
  status: ContentStatus;
  /** Who hid or removed it. */
  moderation: FeedModeration | null;
  commentsOff: boolean;
  decision: FeedDecision | null;
  history: ReadonlyArray<FeedHistoryEntry>;
};

export type CommentStatus = 'live' | 'reported' | 'removed';

export type CommentItem = {
  id: string;
  /** "COMMENT-8841". */
  number: string;
  text: string;
  author: FeedPerson;
  /** Whose post or reel it's on. */
  onOwner: string;
  onKind: ContentKind;
  postedAt: string;
  reports: number;
  report: FeedReport | null;
  status: CommentStatus;
  moderation: FeedModeration | null;
  decision: FeedDecision | null;
  history: ReadonlyArray<FeedHistoryEntry>;
};

export type PhotoStatus = 'live' | 'reported' | 'held' | 'removed';

export type PhotoItem = {
  id: string;
  /** "PHOTO-5530". */
  number: string;
  fileName: string;
  /** The post it's in. */
  postText: string;
  position: number;
  ofPhotos: number;
  author: FeedPerson;
  sharedWith: string;
  /** The text for screen readers, or null when the author didn't add one. */
  description: string | null;
  sizeMb: number;
  postedAt: string;
  reports: number;
  report: FeedReport | null;
  status: PhotoStatus;
  moderation: FeedModeration | null;
  /** When the author was last asked to describe it. */
  descriptionAskedAt: string | null;
  decision: FeedDecision | null;
  history: ReadonlyArray<FeedHistoryEntry>;
};

export type AccessStatus = 'paused' | 'ended' | 'restoredEarly';

/** A pause on someone's posting. */
export type AccessItem = {
  id: string;
  person: FeedPerson;
  status: AccessStatus;
  reason: string;
  by: string;
  startedAt: string;
  /** When posting comes back (paused) or came back (ended). */
  until: string;
};

export type ActivityArea = 'posts' | 'reels' | 'comments' | 'photos' | 'access';

export type ActivityEntry = {
  id: string;
  at: string;
  admin: string;
  area: ActivityArea;
  /** "Removed post". */
  action: string;
  /** "POST-3121", "IMG ward-list-2.jpg", or the candidate's name for posting access. */
  target: string;
  /** The person it's about. */
  person: string;
  personExam: string;
  reason: string;
  /** "7 days", "Early". */
  detail: string | null;
  /** How the person was told, or null when they weren't. */
  told: string | null;
  confirmedWithCode: boolean;
  /** Where "Open" goes, when the item can be opened. */
  link: { area: 'posts' | 'reels' | 'comments' | 'photos'; id: string } | null;
};

export type FeedState = {
  content: ReadonlyArray<ContentItem>;
  comments: ReadonlyArray<CommentItem>;
  photos: ReadonlyArray<PhotoItem>;
  access: ReadonlyArray<AccessItem>;
  activity: ReadonlyArray<ActivityEntry>;
};

/** Pause lengths offered in every pause popup. */
export const PAUSE_DAYS = [3, 7, 14, 30] as const;
export type PauseDays = (typeof PAUSE_DAYS)[number];

export const FEED_LIMITS = { reason: 500, codeLength: 6 } as const;

/** Every change an administrator can make in the feed. */
export type FeedChange =
  | {
      kind: 'content';
      id: string;
      action: 'hide' | 'unhide' | 'remove' | 'restore' | 'approve' | 'decline';
      reason: string;
    }
  | { kind: 'content'; id: string; action: 'commentsOff' | 'commentsOn'; reason: string }
  | {
      kind: 'comment';
      id: string;
      action: 'remove' | 'restore' | 'dismiss';
      reason: string;
    }
  | {
      kind: 'photo';
      id: string;
      action: 'remove' | 'restore' | 'dismiss' | 'askDescription';
      reason: string;
    }
  | {
      kind: 'decide';
      area: 'posts' | 'reels' | 'comments' | 'photos';
      id: string;
      decision: DecisionKind;
      tellAuthor: boolean;
      reason: string;
    }
  | { kind: 'pause'; personId: string; days: PauseDays; reason: string }
  | { kind: 'changeEnd'; accessId: string; until: string; reason: string }
  | { kind: 'restoreAccess'; accessId: string; reason: string };
