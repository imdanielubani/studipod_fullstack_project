/** The states the Feed home can be in (design 20B · Feed, sections 1 and 5). */
export const FEED_PREVIEWS = [
  'default',
  'loading',
  'error',
  'offline',
  'verifyEmail',
  'postNotAvailable',
  'removed',
  'cantPost',
  'endOfFeed',
  'newPosts',
  'quickMenu',
  'noPosts',
  'noPostsInline',
  'caughtUp',
  'noExam',
  'offlineEmpty',
] as const;
export type FeedPreview = (typeof FEED_PREVIEWS)[number];

/** Whole-page empty states: no reels, composer or suggestions, one card in their place. */
export type FeedEmptyKind = 'noPosts' | 'caughtUp' | 'noExam' | 'offlineEmpty';

export function emptyKindOf(preview: FeedPreview): FeedEmptyKind | null {
  switch (preview) {
    case 'noPosts':
    case 'caughtUp':
    case 'noExam':
    case 'offlineEmpty':
      return preview;
    default:
      return null;
  }
}

/**
 * Whether you can post, and if not why: your email isn't verified yet, an admin paused your
 * posting, or you're offline. Reading, liking and commenting stay open in every case.
 */
export type PostingState = 'allowed' | 'verifyEmail' | 'paused' | 'offline';
