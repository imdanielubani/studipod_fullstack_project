/**
 * The Feed API of studipod-backend (`/v1/feed`): posts and reels candidates share, with
 * comments, likes, saves, safety and profiles. Shapes are the backend's views; adapt.ts turns
 * them into what the screens show (lib/types.ts).
 */

export const FEED_ERROR_CODES = {
  unavailable: 'FEED_UNAVAILABLE',
  notFound: 'feed.not_found',
  emailNotVerified: 'feed.email_not_verified',
  postingPaused: 'feed.posting_paused',
  commentsOff: 'feed.comments_off',
  notAllowed: 'feed.not_allowed',
  filesUnavailable: 'feed.files_unavailable',
  fileMissing: 'feed.file_missing',
  fileTooLarge: 'feed.file_too_large',
  fileUnsupported: 'feed.file_unsupported',
  videoTooLong: 'feed.video_too_long',
  uploadNotFound: 'feed.upload_not_found',
  tooManyUploads: 'feed.too_many_uploads',
} as const;

export const API_AUDIENCES = ['exam', 'partners', 'everyone'] as const;
export type ApiAudience = (typeof API_AUDIENCES)[number];

export const API_ASPECTS = ['original', '1:1', '4:5', '16:9'] as const;
export type ApiAspect = (typeof API_ASPECTS)[number];

export const API_RELATIONSHIPS = ['you', 'partner', 'requested', 'none'] as const;

export const API_POST_STATUSES = ['live', 'hidden', 'removed'] as const;

/**
 * Reasons for reporting a post or reel. Comments and collections take all but `falseInfo`
 * (COLLECTION_REPORT_REASONS).
 */
export const FEED_REPORT_REASONS = [
  'patient',
  'liveExam',
  'harassment',
  'spam',
  'falseInfo',
  'other',
] as const;
export type FeedReportReason = (typeof FEED_REPORT_REASONS)[number];

export type ApiPerson = {
  id: string;
  fullName: string;
  initials: string;
  avatarUrl: string | null;
  profession: string;
  exam: string;
  relationship: (typeof API_RELATIONSHIPS)[number];
};

export type ApiMedia = {
  id: string;
  kind: 'photo' | 'video';
  url: string | null;
  posterUrl: string | null;
  alt: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
};

export type ApiVideo = {
  url: string | null;
  posterUrl: string | null;
  contentType: string;
  startMs: number;
  endMs: number;
  durationSeconds: number;
};

export type ApiComment = {
  id: string;
  author: ApiPerson;
  text: string;
  createdAt: string;
  likeCount: number;
  isLiked: boolean;
  isMine: boolean;
  canDelete: boolean;
  replies: ApiComment[];
};

export type ApiPost = {
  id: string;
  kind: 'post' | 'reel';
  author: ApiPerson;
  caption: string;
  media: ApiMedia[];
  video: ApiVideo | null;
  aspect: ApiAspect;
  audience: ApiAudience;
  exams: { id: string; name: string }[];
  postedAt: string;
  likeCount: number;
  isLiked: boolean;
  likedBy: ApiPerson | null;
  commentCount: number;
  shareCount: number;
  isSaved: boolean;
  isEdited: boolean;
  commentsOff: boolean;
  isSeen: boolean;
  status: (typeof API_POST_STATUSES)[number];
  moderation: { reason: string; at: string } | null;
  previewComments: ApiComment[];
};

export type ApiPage = { items: ApiPost[]; nextCursor: string | null };

export type ApiPartnerReels = {
  mine: ApiPost[];
  groups: { person: ApiPerson; reels: ApiPost[]; hasUnseen: boolean }[];
};

export type ApiUpload = {
  id: string;
  kind: 'photo' | 'video';
  url: string | null;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  sizeBytes: number;
};

export type ApiPostingStatus = {
  canPost: boolean;
  reason: 'emailNotVerified' | 'paused' | null;
  pausedUntil: string | null;
  exams: { id: string; name: string }[];
};

export type ApiProfile = {
  person: ApiPerson;
  postCount: number;
  followerCount: number;
  followingCount: number;
  hasUnseenReel: boolean;
  isMuted: boolean;
  isUnfollowed: boolean;
  followedBy: ApiPerson[];
  followedByCount: number;
  /** When they joined StudiPod (ISO); empty from an older server. */
  joinedAt: string;
};

export type ApiCommentPage = { items: ApiComment[]; nextCursor: string | null; total: number };
export type ApiLikers = { items: ApiPerson[]; nextCursor: string | null; total: number };
export type ApiConnections = { items: ApiPerson[]; total: number; page: number; pageSize: number };
export type ApiMutes = { items: (ApiPerson & { mutedAt: string })[] };

export type NewPostInput = {
  caption: string;
  audience: ApiAudience;
  examIds: string[];
  aspect: ApiAspect;
  commentsOff: boolean;
  media: { uploadId: string; alt: string }[];
};

export type NewReelInput = {
  uploadId: string;
  caption: string;
  audience: ApiAudience;
  examIds: string[];
  commentsOff: boolean;
  startMs: number;
  endMs: number;
};

export type PostChanges = {
  caption?: string;
  audience?: ApiAudience;
  examIds?: string[];
  commentsOff?: boolean;
  alts?: { mediaId: string; alt: string }[];
  /**
   * Posts only: the full, ordered photos and videos after the change. Existing ones by
   * `mediaId`, new uploads by `uploadId`; ones left out are deleted. Its words win over `alts`.
   */
  media?: EditedMedia[];
};

export type EditedMedia = { mediaId: string; alt: string } | { uploadId: string; alt: string };

export type UploadOptions = {
  /** Called with 0 to 1 as the file is sent. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  /** Videos: the cover still. */
  poster?: Blob;
  /**
   * Called once every byte is sent and the server is checking and saving the file, so the
   * screen can say "Finishing" instead of sitting at 100%. A later onProgress means it
   * started again (the second way of sending).
   */
  onSent?: () => void;
};

export type FeedApi = {
  home: (cursor?: string) => Promise<ApiPage>;
  newCount: (since: string) => Promise<{ count: number }>;
  status: () => Promise<ApiPostingStatus>;
  post: (id: string) => Promise<ApiPost>;
  reels: (tab: 'forYou' | 'partners', cursor?: string) => Promise<ApiPage>;
  partnerReels: () => Promise<ApiPartnerReels>;
  saved: (cursor?: string) => Promise<ApiPage>;
  profile: (personId: string) => Promise<ApiProfile>;
  personPosts: (personId: string, cursor?: string) => Promise<ApiPage>;
  connections: (
    personId: string,
    kind: 'followers' | 'following',
    page?: number,
  ) => Promise<ApiConnections>;
  upload: (file: Blob, name: string, options?: UploadOptions) => Promise<ApiUpload>;
  createPost: (input: NewPostInput) => Promise<ApiPost>;
  createReel: (input: NewReelInput) => Promise<ApiPost>;
  updatePost: (id: string, changes: PostChanges) => Promise<ApiPost>;
  deletePost: (id: string) => Promise<void>;
  like: (id: string, isLiked: boolean) => Promise<{ isLiked: boolean; likeCount: number }>;
  likers: (id: string, cursor?: string) => Promise<ApiLikers>;
  save: (id: string, isSaved: boolean) => Promise<{ isSaved: boolean }>;
  dismiss: (id: string, kind: 'hide' | 'notInterested') => Promise<void>;
  undismiss: (id: string) => Promise<void>;
  share: (id: string) => Promise<{ shareCount: number }>;
  seen: (id: string) => Promise<void>;
  comments: (postId: string, cursor?: string) => Promise<ApiCommentPage>;
  addComment: (postId: string, text: string, parentId?: string) => Promise<ApiComment>;
  deleteComment: (commentId: string) => Promise<void>;
  likeComment: (
    commentId: string,
    isLiked: boolean,
  ) => Promise<{ isLiked: boolean; likeCount: number }>;
  report: (input: {
    type: 'post' | 'comment' | 'collection';
    id: string;
    reason: FeedReportReason;
    note?: string;
  }) => Promise<void>;
  mutes: () => Promise<ApiMutes>;
  mute: (personId: string, isMuted: boolean) => Promise<void>;
  unfollow: (personId: string, isUnfollowed: boolean) => Promise<void>;
};
