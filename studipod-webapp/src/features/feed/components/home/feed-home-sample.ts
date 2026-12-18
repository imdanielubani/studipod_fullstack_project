import { FEED_PHOTOS, MY_POSTS, ME_ID } from '../../lib/sample-feed';
import { isFresh } from '../../lib/expiry';
import type { FeedPost } from '../../lib/types';

/**
 * Sample content only the Feed home shows (design 20B · Feed, section 1): your post waiting
 * for review, the posts behind "3 new posts" and the post an admin removed. Nothing here is
 * fetched or sent.
 */

/** Your post right after sharing it, while a moderator checks it ("Waiting for review"). */
export const REVIEW_POST: FeedPost = {
  id: 'post-me-review',
  authorId: ME_ID,
  caption:
    'My notes from tonight’s physics session with Sarah Kelly: Doppler, the oxygen cascade and a page of practice questions. Corrections welcome.',
  media: [
    {
      id: 'm1',
      kind: 'photo',
      src: FEED_PHOTOS.oralPractice,
      alt: 'Two doctors high-fiving in front of a whiteboard that says Oral Exam Practice',
    },
    {
      id: 'm2',
      kind: 'photo',
      src: FEED_PHOTOS.ultrasound,
      alt: 'Handwritten notes on ultrasound and the Doppler effect',
    },
    {
      id: 'm3',
      kind: 'photo',
      src: FEED_PHOTOS.cardiacOutput,
      alt: 'A tablet showing a graph of cardiac output during exercise',
    },
  ],
  aspect: '4:5',
  audience: 'exam',
  ago: 'Just now',
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  comments: [],
  status: 'inReview',
  exams: ['Final FRCA'],
};

/** The posts that arrived while you were reading: they appear when you tap the pill. */
export const NEW_POSTS: readonly FeedPost[] = [
  {
    id: 'post-new-sarah',
    authorId: 'sarah-kelly',
    caption:
      'Tonight’s oxygen cascade drill, drawn from memory twice. The second one took four minutes.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: FEED_PHOTOS.heart,
        alt: 'A whiteboard diagram with labelled arrows',
      },
    ],
    aspect: '1:1',
    audience: 'exam',
    ago: '2 mins ago',
    likeCount: 3,
    likedById: 'chidi-okafor',
    commentCount: 0,
    shareCount: 0,
    comments: [],
  },
  {
    id: 'post-new-rahul',
    authorId: 'rahul-patel',
    caption:
      'Pharmacology flashcards for the week, sorted by the questions we got wrong on Sunday.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: FEED_PHOTOS.studyTable,
        alt: 'Flashcards spread across a library table',
      },
    ],
    aspect: '16:9',
    audience: 'partners',
    ago: '5 mins ago',
    likeCount: 6,
    likedById: 'sarah-kelly',
    commentCount: 1,
    shareCount: 0,
    comments: [
      {
        id: 'c1',
        authorId: 'sarah-kelly',
        text: 'The wrong ones first. Good plan.',
        ago: '3m',
        likeCount: 1,
      },
    ],
  },
  {
    id: 'post-new-ben',
    authorId: 'ben-turner',
    caption: 'One page on the diabetic patient before surgery. Shout if anything is missing.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: FEED_PHOTOS.diabetes,
        alt: 'A revision card about type 2 diabetes',
      },
    ],
    aspect: '4:5',
    audience: 'exam',
    ago: '9 mins ago',
    likeCount: 11,
    likedById: 'rahul-patel',
    commentCount: 2,
    shareCount: 1,
    comments: [
      {
        id: 'c1',
        authorId: 'rahul-patel',
        text: 'Saving this for the morning.',
        ago: '6m',
        likeCount: 0,
      },
      {
        id: 'c2',
        authorId: 'tom-walker',
        text: 'Clear and short. Thank you, Ben.',
        ago: '4m',
        likeCount: 2,
      },
    ],
  },
];

/** The post an admin removed, with the reason and the date (design "Your post was removed"). */
export const REMOVED_SAMPLE = {
  /** ISO date the admin removed it. */
  removedOn: '2026-12-14',
  reason: 'Sharing questions from a live exam',
  excerpt:
    'Here are the exact SOE questions from this morning’s sitting, as close to word for word as I can remember…',
} as const;

/** The date an admin's pause on your posting ends (design "You can’t post right now"). */
export const POSTING_PAUSED_UNTIL = '2026-12-22';

/** Things the Feed home skips or folds, from what you did during this visit. */
export type FeedFilters = {
  deleted: Readonly<Record<string, true>>;
  notInterested: Readonly<Record<string, true>>;
  muted: Readonly<Record<string, true>>;
  blocked: Readonly<Record<string, true>>;
};

/** Posts you shared during this visit: in your posts but not in the sample. */
export function sharedThisVisit(myPosts: readonly FeedPost[]): readonly FeedPost[] {
  const sample = new Set(MY_POSTS.map((post) => post.id));
  return myPosts.filter((post) => !sample.has(post.id));
}

/**
 * The Feed in order: posts you just shared, then everyone else's. Deleted posts, posts you
 * marked "Not interested" and posts by people you muted or blocked are left out. Hidden posts
 * stay (they fold into a "Post hidden" row with Undo).
 */
export function visibleFeedPosts(
  shared: readonly FeedPost[],
  posts: readonly FeedPost[],
  filters: FeedFilters,
): readonly FeedPost[] {
  const seen = new Set<string>();
  return [...shared, ...posts].filter((post) => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    if (filters.deleted[post.id] || filters.notInterested[post.id]) return false;
    // Posts and reels leave the Feed 24 hours after they were posted.
    if (!isFresh(post)) return false;
    return !filters.muted[post.authorId] && !filters.blocked[post.authorId];
  });
}
