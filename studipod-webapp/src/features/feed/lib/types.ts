/**
 * The Feed's shapes (design 20B · Feed): what the screens show. The sample and the API
 * (features/feed/api, converted in adapt.ts) both fill them.
 */

/** Avatar fills from the Feed design, an initials palette with no semantic token. */
export type FeedTone =
  | 'blue'
  | 'brand'
  | 'green'
  | 'rose'
  | 'amber'
  | 'navy'
  | 'slate'
  | 'violet'
  | 'teal'
  | 'pink'
  | 'royal'
  | 'crimson'
  | 'cyan';

/** How the signed-in candidate is linked to someone. */
export type Relationship = 'you' | 'partner' | 'requested' | 'none';

export type FeedPerson = {
  id: string;
  /** Always the full name, never a shortened surname. */
  name: string;
  initials: string;
  tone: FeedTone;
  /** "Medical doctor", "Software engineer". */
  profession: string;
  /** "Final FRCA", "AWS Solutions Architect". */
  exam: string;
  /** Short line under their name on a profile. */
  bio: string;
  /** Town or city: "Manchester". */
  location: string;
  /** Country, when it isn’t the United Kingdom. */
  country?: string;
  /** ISO date they joined StudiPod. */
  joined: string;
  relationship: Relationship;
  postCount: number;
  followerCount: number;
  followingCount: number;
  /** Why they are suggested ("Study partner of Chidi Okafor"). */
  reason?: string;
  /** Their profile photo, when they have one (the API's); initials show otherwise. */
  photoUrl?: string | null;
};

/** Who can see a post: exam candidates (the default), study partners, or everyone. */
export type Audience = 'exam' | 'partners' | 'everyone';

/** The shapes a photo can be cropped to. */
export type AspectRatio = '1:1' | '4:5' | '16:9';

export type FeedMedia =
  | {
      id: string;
      kind: 'photo';
      src: string;
      /** Describes the photo for screen readers (alt text from the composer). */
      alt: string;
    }
  | {
      id: string;
      kind: 'video';
      /** The still shown before it plays (sample videos have no file). */
      poster: string;
      /** The video itself (a short-lived link); sample videos have none. */
      src?: string;
      alt: string;
      /** "0:42". */
      duration: string;
      /** Shown with the "Reel" badge. */
      isReel?: boolean;
      /** A reel plays only from here to `endMs` (milliseconds into the file). */
      startMs?: number;
      endMs?: number;
    };

export type FeedComment = {
  id: string;
  authorId: string;
  text: string;
  /** "2h", "1d". */
  ago: string;
  likeCount: number;
  replies?: readonly FeedComment[];
  /** You liked it before this visit (the count already includes your like). */
  isLikedByYou?: boolean;
  /** Yours, or on your post: you can delete it. Worked out from the ids when not given. */
  canDelete?: boolean;
};

/** Moderation state of your own post. */
export type PostStatus = 'live' | 'hidden' | 'removed';

export type FeedPost = {
  id: string;
  authorId: string;
  caption: string;
  media: readonly FeedMedia[];
  aspect: AspectRatio;
  audience: Audience;
  /** "2 hours ago". */
  ago: string;
  /** When it was posted, when known exactly (posts made in this visit). */
  postedAt?: string;
  likeCount: number;
  /** You liked it before this visit (the count already includes your like). */
  isLikedByYou?: boolean;
  /** The first person named in "Liked by …". */
  likedById?: string;
  commentCount: number;
  shareCount: number;
  comments: readonly FeedComment[];
  isEdited?: boolean;
  areCommentsOff?: boolean;
  status?: PostStatus;
  /** Exams it was shared to (your own posts). */
  exams?: readonly string[];
  /** You saved it before this visit. */
  isSavedByYou?: boolean;
  /** Why an administrator removed or hid it (your own posts). */
  moderationReason?: string;
};

export type FeedReel = {
  id: string;
  authorId: string;
  poster: string;
  alt: string;
  caption: string;
  duration: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  comments: readonly FeedComment[];
  ago: string;
  /** When it was posted, when known exactly (reels made in this visit). */
  postedAt?: string;
  /** Not watched yet: the blue outline in the Partner reels row. */
  isNew: boolean;
  /** The video (a short-lived link); sample reels have none and play their still. */
  src?: string;
  /** Plays from here to `endMs` (milliseconds into the video). */
  startMs?: number;
  endMs?: number;
  isLikedByYou?: boolean;
  isSavedByYou?: boolean;
  areCommentsOff?: boolean;
  status?: PostStatus;
  audience?: Audience;
  exams?: readonly string[];
};

/** Profile collections (highlights): subject notes, reels and wins. */
export type FeedCollection = {
  id: string;
  kind: 'subject' | 'reels' | 'wins';
  title: string;
  cover: string;
  postIds: readonly string[];
};
