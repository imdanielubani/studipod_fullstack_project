import { z } from 'zod';

/**
 * Feed moderation: posts, reels, comments, photos, profile collections and stories candidates
 * share, who may post, and every action an administrator took. Implemented in studipod-backend under
 * /api/v1/admin/feed. Reading needs feed.view; hiding, removing, restoring, comments, photos
 * and decisions need feed.act; pausing needs feed.posting_access. Posts and reels go live at
 * once; moderation only follows reports. People who report something are never named, only
 * counted.
 */
const enc = encodeURIComponent;
const iso = z.string();
const int = z.number().int();

/** A candidate as the feed shows them to an administrator. */
export const feedPersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  /** Masked, as on the Users pages. */
  email: z.string(),
  /** Their profile photo; null (or left out by an older API) when they have none. */
  avatarUrl: z.string().nullable().default(null),
  /** The exam they prepare for ("Final FRCA"), or "No exam yet". */
  exam: z.string(),
  /** "Medical doctor", or "Not given". */
  profession: z.string(),
  /** "Oct 2026". */
  joined: z.string(),
  earlierReports: int,
  posts: int,
});
export type FeedPerson = z.infer<typeof feedPersonSchema>;

/** Who did something to an item, when and why. */
export const feedModerationSchema = z.object({ by: z.string(), at: iso, reason: z.string() });
export type FeedModeration = z.infer<typeof feedModerationSchema>;

/** Reports on an item: the people who reported it are never shown. */
export const feedReportSchema = z.object({
  /** "Sharing questions from a live exam". */
  reason: z.string(),
  firstAt: iso,
  dueAt: iso,
  /** What the people reporting wrote, newest first. */
  notes: z.array(z.string()),
});
export type FeedReport = z.infer<typeof feedReportSchema>;

/** A line in an item's history. */
export const feedHistorySchema = z.object({ at: iso, title: z.string(), detail: z.string() });
export type FeedHistoryEntry = z.infer<typeof feedHistorySchema>;

export const DECISION_KINDS = ['remove', 'removeAndPause', 'hide', 'dismiss'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

/** What was decided on a reported item. */
export const feedDecisionSchema = z.object({
  kind: z.enum(DECISION_KINDS),
  label: z.string(),
  reason: z.string(),
  by: z.string(),
  at: iso,
  toldAuthor: z.boolean(),
});
export type FeedDecision = z.infer<typeof feedDecisionSchema>;

/** Posts and reels share one shape. */
export const CONTENT_KINDS = ['post', 'reel'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];
export const CONTENT_STATUSES = ['live', 'reported', 'hidden', 'removed'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const POST_CATEGORIES = ['Question', 'Notes', 'Win', 'Tip'] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];

const reviewable = {
  reports: int,
  report: feedReportSchema.nullable(),
  /** Who hid or removed it. */
  moderation: feedModerationSchema.nullable(),
  decision: feedDecisionSchema.nullable(),
  /** Oldest first. Empty in lists; filled when one item is opened. */
  history: z.array(feedHistorySchema),
};

/** A photo or video in a post; the link is signed and lasts a few minutes. */
export const feedMediaSchema = z.object({
  id: z.string(),
  kind: z.enum(['photo', 'video']),
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  alt: z.string().nullable(),
  isRemoved: z.boolean(),
});
export type FeedMedia = z.infer<typeof feedMediaSchema>;

/** A reel's video: candidates see the part from `startMs` to `endMs`. */
export const feedVideoSchema = z.object({
  url: z.string().nullable(),
  posterUrl: z.string().nullable(),
  startMs: int,
  endMs: int.nullable(),
});
export type FeedVideo = z.infer<typeof feedVideoSchema>;

export const contentItemSchema = z.object({
  id: z.string(),
  kind: z.enum(CONTENT_KINDS),
  /** "POST-3121", "REEL-2207". */
  number: z.string(),
  text: z.string(),
  /** Posts only. */
  category: z.enum(POST_CATEGORIES).nullable(),
  photoCount: int,
  /** Reels only: "0:58". */
  duration: z.string().nullable(),
  author: feedPersonSchema,
  /** An exam name, "Study partners" or "Everyone". */
  sharedWith: z.string(),
  postedAt: iso,
  status: z.enum(CONTENT_STATUSES),
  commentsOff: z.boolean(),
  /** Photos and videos, in order (an older API sends none). */
  media: z.array(feedMediaSchema).default([]),
  /** Reels only. */
  video: feedVideoSchema.nullable().default(null),
  ...reviewable,
});
export type ContentItem = z.infer<typeof contentItemSchema>;

export const COMMENT_STATUSES = ['live', 'reported', 'removed'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const commentItemSchema = z.object({
  id: z.string(),
  /** "COMMENT-8841". */
  number: z.string(),
  text: z.string(),
  author: feedPersonSchema,
  /** Whose post or reel it's on. */
  onOwner: z.string(),
  onKind: z.enum(CONTENT_KINDS),
  postedAt: iso,
  status: z.enum(COMMENT_STATUSES),
  ...reviewable,
});
export type CommentItem = z.infer<typeof commentItemSchema>;

export const PHOTO_STATUSES = ['live', 'reported', 'removed'] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];

export const photoItemSchema = z.object({
  id: z.string(),
  /** "PHOTO-5530". */
  number: z.string(),
  fileName: z.string(),
  /** The post it's in. */
  postId: z.string().nullable(),
  postText: z.string(),
  position: int,
  ofPhotos: int,
  author: feedPersonSchema,
  sharedWith: z.string(),
  /** The text for screen readers, or null when the author didn't add one. */
  description: z.string().nullable(),
  sizeMb: z.number(),
  postedAt: iso,
  status: z.enum(PHOTO_STATUSES),
  /** When the author was last asked to describe it. */
  descriptionAskedAt: iso.nullable(),
  kind: z.enum(['photo', 'video']).default('photo'),
  /** Signed and short-lived; null without file storage (or from an older API). */
  url: z.string().nullable().default(null),
  posterUrl: z.string().nullable().default(null),
  ...reviewable,
});
export type PhotoItem = z.infer<typeof photoItemSchema>;

export const ACCESS_STATUSES = ['paused', 'ended', 'restoredEarly'] as const;
export type AccessStatus = (typeof ACCESS_STATUSES)[number];

/** A pause on someone's posting. */
export const accessItemSchema = z.object({
  id: z.string(),
  person: feedPersonSchema,
  status: z.enum(ACCESS_STATUSES),
  reason: z.string(),
  by: z.string(),
  startedAt: iso,
  /** When posting comes back (paused) or came back (ended). */
  until: iso,
});
export type AccessItem = z.infer<typeof accessItemSchema>;

export const COLLECTION_STATUSES = ['live', 'reported', 'removed'] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];

/** A post or reel in a collection, in the owner's order. */
export const collectionPostSchema = z.object({
  id: z.string(),
  /** "POST-3121", "REEL-2207". */
  number: z.string(),
  kind: z.enum(CONTENT_KINDS),
  text: z.string(),
  status: z.enum(CONTENT_STATUSES),
});
export type CollectionPost = z.infer<typeof collectionPostSchema>;

/** A named set of a candidate's own posts and reels on their profile. */
export const collectionItemSchema = z.object({
  id: z.string(),
  /** "COLLECTION-12". */
  number: z.string(),
  title: z.string(),
  owner: feedPersonSchema,
  status: z.enum(COLLECTION_STATUSES),
  /** Posts and reels in it that aren't removed. */
  postCount: int,
  createdAt: iso,
  updatedAt: iso,
  reports: int,
  report: feedReportSchema.nullable(),
  /** Who removed it, when and why (only while removed). */
  moderation: feedModerationSchema.nullable(),
  /** In the owner's order. Empty in lists; filled when one collection is opened. */
  posts: z.array(collectionPostSchema).default([]),
  /** Oldest first. Empty in lists; filled when one collection is opened. */
  history: z.array(feedHistorySchema),
});
export type CollectionItem = z.infer<typeof collectionItemSchema>;

/** The longest collection title candidates can give. */
export const COLLECTION_TITLE_MAX = 40;

/** `reported`: live with reports waiting. `expired`: its 24 hours ran out, so nobody sees it. */
export const STORY_STATUSES = ['live', 'reported', 'removed', 'expired'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];

/**
 * A photo or short video (up to 60 seconds) a candidate shares with their study partners for
 * 24 hours. Ones that ran out stay while reports on them wait (up to 7 days), then are deleted.
 */
export const storyItemSchema = z.object({
  id: z.string(),
  /** "STORY-12". */
  number: z.string(),
  kind: z.enum(['photo', 'video']),
  /** Empty when the owner added no words. */
  text: z.string(),
  owner: feedPersonSchema,
  status: z.enum(STORY_STATUSES),
  /** Signed and short-lived. */
  url: z.string().nullable(),
  /** Videos: the cover still. */
  posterUrl: z.string().nullable(),
  durationSeconds: z.number().nullable(),
  /** Study partners who opened it. */
  viewCount: int,
  createdAt: iso,
  /** 24 hours after it was shared. */
  expiresAt: iso,
  /** Every report, handled or not. */
  reports: int,
  report: feedReportSchema.nullable(),
  /** Reported and past the due time. */
  isOverdue: z.boolean(),
  /** Who removed it, when and why (only while removed). */
  moderation: feedModerationSchema.nullable(),
  /** Oldest first. Empty in lists; filled when one story is opened. */
  history: z.array(feedHistorySchema),
});
export type StoryItem = z.infer<typeof storyItemSchema>;

export const ACTIVITY_AREAS = [
  'posts',
  'reels',
  'comments',
  'photos',
  'collections',
  'stories',
  'access',
] as const;
export type ActivityArea = (typeof ACTIVITY_AREAS)[number];
export const ITEM_AREAS = ['posts', 'reels', 'comments', 'photos'] as const;
export type ItemArea = (typeof ITEM_AREAS)[number];
/** Everything Activity can open: an item, a collection or a story. */
export const LINK_AREAS = [...ITEM_AREAS, 'collections', 'stories'] as const;
export type LinkArea = (typeof LINK_AREAS)[number];

export const activityEntrySchema = z.object({
  id: z.string(),
  at: iso,
  /** "StudiPod" when nobody did it (a pause that ran to its end). */
  admin: z.string(),
  area: z.enum(ACTIVITY_AREAS),
  /** "Removed post". */
  action: z.string(),
  /** "POST-3121", "IMG ward-list-2.jpg", or the candidate's name for posting access. */
  target: z.string(),
  /** The person it's about. */
  person: z.string(),
  personExam: z.string(),
  reason: z.string(),
  /** "7 days", "Early". */
  detail: z.string().nullable(),
  /** How the person was told, or null when they weren't. */
  told: z.string().nullable(),
  confirmedWithCode: z.boolean(),
  /** Where "Open" goes, when the item can be opened. */
  link: z.object({ area: z.enum(LINK_AREAS), id: z.string() }).nullable(),
});
export type ActivityEntry = z.infer<typeof activityEntrySchema>;

/** Everything in the feed: what the sample data (mock mode and tests) is made of. */
export type FeedState = {
  content: ReadonlyArray<ContentItem>;
  comments: ReadonlyArray<CommentItem>;
  photos: ReadonlyArray<PhotoItem>;
  collections: ReadonlyArray<CollectionItem>;
  stories: ReadonlyArray<StoryItem>;
  access: ReadonlyArray<AccessItem>;
  activity: ReadonlyArray<ActivityEntry>;
};

/** Pause lengths offered in every pause popup. */
export const PAUSE_DAYS = [3, 7, 14, 30] as const;
export type PauseDays = (typeof PAUSE_DAYS)[number];

export const FEED_LIMITS = { reason: 500, codeLength: 6 } as const;
/** Rows on one page of every Feed list. */
export const FEED_PAGE_SIZE = 8;

// ─── Lists ───────────────────────────────────────────────────────────────────────────────

export type ContentTab = 'all' | 'reported' | 'hidden' | 'removed';
export type CommentTab = 'all' | 'reported' | 'removed';
export type PhotoTab = 'all' | 'reported' | 'noDescription' | 'removed';
export type CollectionTab = 'all' | 'reported' | 'removed';
export type StoryTab = 'all' | 'reported' | 'removed';
export type AccessTab = 'paused' | 'ended';
export type ActivityTab = 'all' | ActivityArea;
export type PostedRange = 'any' | 'day' | 'week' | 'month';
export type EndsRange = 'any' | 'week' | 'month';
export type WhenRange = 'week' | 'month' | 'year';

type PageQuery = { search: string; page: number };
/** `sharedWith`: "all", "everyone", "partners" or an exam id. */
export type ContentQuery = PageQuery & {
  kind: ContentKind;
  tab: ContentTab;
  sharedWith: string;
  posted: PostedRange;
};
export type CommentQuery = PageQuery & {
  tab: CommentTab;
  where: 'all' | ContentKind;
  posted: PostedRange;
};
export type PhotoQuery = PageQuery & { tab: PhotoTab; sharedWith: string; posted: PostedRange };
/** Search matches the title, the owner's full name or the number. */
export type CollectionQuery = PageQuery & { tab: CollectionTab };
/** Search matches the story's words, the owner's full name or the number. */
export type StoryQuery = PageQuery & { tab: StoryTab };
/** `exam`: "all" or the id of the candidate's main exam. */
export type AccessQuery = PageQuery & { tab: AccessTab; exam: string; ends: EndsRange };
/** `admin`: "all" or an administrator id. */
export type ActivityQuery = PageQuery & { tab: ActivityTab; admin: string; when: WhenRange };

const pageOf = <T extends z.ZodType, C extends readonly [string, ...string[]], S extends string>(
  item: T,
  tabs: C,
  stats: readonly S[],
) =>
  z.object({
    items: z.array(item),
    page: int,
    pageSize: int,
    /** In the tab, with the search and filters. */
    total: int,
    /** Each tab, with the search and filters. */
    counts: z.object(
      Object.fromEntries(tabs.map((tab) => [tab, int])) as Record<C[number], typeof int>,
    ),
    /** Everything in the area, before the tab, search and filters (for the empty states). */
    totalInArea: int,
    /** Of everything in the area. */
    stats: z.object(Object.fromEntries(stats.map((stat) => [stat, int])) as Record<S, typeof int>),
  });

export const contentPageSchema = pageOf(
  contentItemSchema,
  ['all', 'reported', 'hidden', 'removed'],
  ['thisWeek', 'reported', 'overdue'],
);
export type ContentPage = z.infer<typeof contentPageSchema>;
export const commentPageSchema = pageOf(
  commentItemSchema,
  ['all', 'reported', 'removed'],
  ['thisWeek', 'reported', 'removed', 'overdue'],
);
export type CommentPage = z.infer<typeof commentPageSchema>;
export const photoPageSchema = pageOf(
  photoItemSchema,
  ['all', 'reported', 'noDescription', 'removed'],
  ['thisWeek', 'reported', 'noDescription', 'overdue'],
);
export type PhotoPage = z.infer<typeof photoPageSchema>;
export const collectionPageSchema = pageOf(
  collectionItemSchema,
  ['all', 'reported', 'removed'],
  ['thisWeek', 'reported', 'removed', 'overdue'],
);
export type CollectionPage = z.infer<typeof collectionPageSchema>;
/** `today`: stories shared in the last 24 hours. */
export const storyPageSchema = pageOf(
  storyItemSchema,
  ['all', 'reported', 'removed'],
  ['today', 'reported', 'removed', 'overdue'],
);
export type StoryPage = z.infer<typeof storyPageSchema>;
export const accessPageSchema = pageOf(
  accessItemSchema,
  ['paused', 'ended'],
  ['paused', 'endsThisWeek'],
);
export type AccessPage = z.infer<typeof accessPageSchema>;
export const activityPageSchema = pageOf(
  activityEntrySchema,
  ['all', 'posts', 'reels', 'comments', 'photos', 'collections', 'stories', 'access'],
  ['thisWeek'],
);
export type ActivityPage = z.infer<typeof activityPageSchema>;

export const feedSummarySchema = z.object({ waiting: int });
export type FeedSummary = z.infer<typeof feedSummarySchema>;

const optionSchema = z.object({ id: z.string(), name: z.string() });
export const feedFiltersSchema = z.object({
  /** Exams posts were shared with. */
  exams: z.array(optionSchema),
  /** Main exams of paused candidates. */
  pauseExams: z.array(optionSchema),
  /** Administrators who appear in Activity. */
  admins: z.array(z.object({ id: z.string(), fullName: z.string() })),
});
export type FeedFilters = z.infer<typeof feedFiltersSchema>;

// ─── Changes ─────────────────────────────────────────────────────────────────────────────

/** Every change an administrator can make in the feed. */
export type FeedChange =
  | {
      kind: 'content';
      id: string;
      action: 'hide' | 'unhide' | 'remove' | 'restore' | 'commentsOff' | 'commentsOn';
      reason: string;
    }
  | { kind: 'comment'; id: string; action: 'remove' | 'restore' | 'dismiss'; reason: string }
  | {
      kind: 'photo';
      id: string;
      action: 'remove' | 'restore' | 'dismiss' | 'askDescription';
      reason: string;
    }
  | {
      kind: 'collection';
      id: string;
      action: 'dismiss' | 'rename' | 'remove' | 'restore';
      reason: string;
      /** Rename only: the new, neutral title. */
      title?: string;
    }
  | { kind: 'story'; id: string; action: 'dismiss' | 'remove' | 'restore'; reason: string }
  | {
      kind: 'decide';
      area: ItemArea;
      id: string;
      decision: DecisionKind;
      tellAuthor: boolean;
      reason: string;
    }
  | { kind: 'pause'; personId: string; days: PauseDays; reason: string }
  | { kind: 'changeEnd'; accessId: string; until: string; reason: string }
  | { kind: 'restoreAccess'; accessId: string; reason: string };

export const feedChallengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type FeedChallenge = z.infer<typeof feedChallengeSchema>;

/** What changed: the lists and that item reload. */
export const feedChangeResultSchema = z.object({
  area: z.enum(ACTIVITY_AREAS),
  id: z.string(),
});
export type FeedChangeResult = z.infer<typeof feedChangeResultSchema>;

/** A change saves at once, or asks for the emailed code first. */
export const feedChangeResponseSchema = z.union([
  z.object({ challenge: feedChallengeSchema }),
  feedChangeResultSchema,
]);
export type FeedChangeResponse = z.infer<typeof feedChangeResponseSchema>;

export const FEED_ERROR_CODES = {
  notFound: 'feed.not_found',
  invalidState: 'feed.invalid_state',
  alreadyDecided: 'feed.already_decided',
  notAllowed: 'feed.not_allowed',
} as const;

// ─── Endpoints ───────────────────────────────────────────────────────────────────────────

const BASE = 'admin/feed';
/** The longest search the endpoints accept. */
export const FEED_SEARCH_MAX = 100;

function withPaging(params: Record<string, string>, search: string, page: number): string {
  const query = new URLSearchParams(params);
  const term = search.trim().slice(0, FEED_SEARCH_MAX);
  if (term) query.set('q', term);
  query.set('page', String(page));
  query.set('pageSize', String(FEED_PAGE_SIZE));
  return query.toString();
}

const KEBAB: Record<string, string> = {
  commentsOff: 'comments-off',
  commentsOn: 'comments-on',
  askDescription: 'ask-description',
};
const DECISION_PATH: Record<ItemArea, string> = {
  posts: 'content',
  reels: 'content',
  comments: 'comments',
  photos: 'photos',
};

export const FEED_ENDPOINTS = {
  summary: `${BASE}/summary`,
  filters: `${BASE}/filters`,
  content: (q: ContentQuery) =>
    `${BASE}/content?${withPaging({ kind: q.kind, tab: q.tab, sharedWith: q.sharedWith, posted: q.posted }, q.search, q.page)}`,
  contentItem: (id: string, kind: ContentKind) => `${BASE}/content/${enc(id)}?kind=${kind}`,
  comments: (q: CommentQuery) =>
    `${BASE}/comments?${withPaging({ tab: q.tab, where: q.where, posted: q.posted }, q.search, q.page)}`,
  comment: (id: string) => `${BASE}/comments/${enc(id)}`,
  photos: (q: PhotoQuery) =>
    `${BASE}/photos?${withPaging({ tab: q.tab, sharedWith: q.sharedWith, posted: q.posted }, q.search, q.page)}`,
  photo: (id: string) => `${BASE}/photos/${enc(id)}`,
  collections: (q: CollectionQuery) =>
    `${BASE}/collections?${withPaging({ tab: q.tab }, q.search, q.page)}`,
  collection: (id: string) => `${BASE}/collections/${enc(id)}`,
  stories: (q: StoryQuery) => `${BASE}/stories?${withPaging({ tab: q.tab }, q.search, q.page)}`,
  story: (id: string) => `${BASE}/stories/${enc(id)}`,
  access: (q: AccessQuery) =>
    `${BASE}/posting-access?${withPaging({ tab: q.tab, exam: q.exam, ends: q.ends }, q.search, q.page)}`,
  activity: (q: ActivityQuery) =>
    `${BASE}/activity?${withPaging({ tab: q.tab, admin: q.admin, when: q.when }, q.search, q.page)}`,
  /** Where a change is sent, and its body. */
  change: (change: FeedChange): { path: string; body: Record<string, unknown> } => {
    switch (change.kind) {
      case 'content':
        return {
          path: `${BASE}/content/${enc(change.id)}/${KEBAB[change.action] ?? change.action}`,
          body: { reason: change.reason },
        };
      case 'comment':
        return {
          path: `${BASE}/comments/${enc(change.id)}/${change.action}`,
          body: { reason: change.reason },
        };
      case 'photo':
        return {
          path: `${BASE}/photos/${enc(change.id)}/${KEBAB[change.action] ?? change.action}`,
          body: { reason: change.reason },
        };
      case 'collection':
        return {
          path: `${BASE}/collections/${enc(change.id)}/${change.action}`,
          body:
            change.action === 'rename'
              ? { reason: change.reason, title: change.title ?? '' }
              : { reason: change.reason },
        };
      case 'story':
        return {
          path: `${BASE}/stories/${enc(change.id)}/${change.action}`,
          body: { reason: change.reason },
        };
      case 'decide':
        return {
          path: `${BASE}/${DECISION_PATH[change.area]}/${enc(change.id)}/decision`,
          body: { decision: change.decision, tellAuthor: change.tellAuthor, reason: change.reason },
        };
      case 'pause':
        return {
          path: `${BASE}/posting-access`,
          body: { personId: change.personId, days: change.days, reason: change.reason },
        };
      case 'changeEnd':
        return {
          path: `${BASE}/posting-access/${enc(change.accessId)}/end-date`,
          body: { until: change.until, reason: change.reason },
        };
      case 'restoreAccess':
        return {
          path: `${BASE}/posting-access/${enc(change.accessId)}/restore`,
          body: { reason: change.reason },
        };
    }
  },
  confirm: (challengeId: string) => `${BASE}/challenges/${enc(challengeId)}/confirm`,
  resend: (challengeId: string) => `${BASE}/challenges/${enc(challengeId)}/resend`,
};

/** The Feed endpoints, from the API or from the sample data in mock mode. */
export interface FeedApi {
  getSummary(): Promise<FeedSummary>;
  getFilters(): Promise<FeedFilters>;
  listContent(query: ContentQuery): Promise<ContentPage>;
  getContent(id: string, kind: ContentKind): Promise<ContentItem>;
  listComments(query: CommentQuery): Promise<CommentPage>;
  getComment(id: string): Promise<CommentItem>;
  listPhotos(query: PhotoQuery): Promise<PhotoPage>;
  getPhoto(id: string): Promise<PhotoItem>;
  listCollections(query: CollectionQuery): Promise<CollectionPage>;
  getCollection(id: string): Promise<CollectionItem>;
  listStories(query: StoryQuery): Promise<StoryPage>;
  getStory(id: string): Promise<StoryItem>;
  listAccess(query: AccessQuery): Promise<AccessPage>;
  listActivity(query: ActivityQuery): Promise<ActivityPage>;
  change(change: FeedChange): Promise<FeedChangeResponse>;
  confirm(challengeId: string, code: string): Promise<FeedChangeResult>;
  resend(challengeId: string): Promise<FeedChallenge>;
}
