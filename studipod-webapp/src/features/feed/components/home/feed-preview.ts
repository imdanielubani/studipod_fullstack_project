/**
 * Which Feed to show (design 20B · Feed, sections 1 and 5). Only `default` is real once the
 * Feed has data; the others let every state in the design be reviewed with `?preview=` while
 * the Feed runs on sample data.
 */
export const FEED_PREVIEWS = [
  'default',
  'loading',
  'error',
  'offline',
  'verifyEmail',
  'inReview',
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

export function parseFeedPreview(value: unknown): FeedPreview {
  const raw = Array.isArray(value) ? (value as unknown[])[0] : value;
  return FEED_PREVIEWS.find((preview) => preview === raw) ?? 'default';
}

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

export function postingStateOf(preview: FeedPreview): PostingState {
  if (preview === 'verifyEmail') return 'verifyEmail';
  if (preview === 'cantPost') return 'paused';
  if (preview === 'offline' || preview === 'offlineEmpty') return 'offline';
  return 'allowed';
}
