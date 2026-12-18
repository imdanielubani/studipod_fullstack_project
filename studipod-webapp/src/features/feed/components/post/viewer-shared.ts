import type { FeedOverlay } from '../../lib/feed-ui-store';
import type { AspectRatio, FeedComment, FeedPost } from '../../lib/types';
import { closeOverlay } from './overlay-return';

export type ViewerOverlay = Extract<FeedOverlay, { kind: 'viewer' }>;

/** Width over height, so the photo column fits the screen height. */
export const RATIO: Readonly<Record<AspectRatio, number>> = {
  '1:1': 1,
  '4:5': 0.8,
  '16:9': 16 / 9,
};

/** Grows the photo in from 95% over 300ms (design motion notes: photo viewer). */
export const GROW_IN = 'animate-in fade-in-0 zoom-in-95 animation-duration-300 ease-out';

/** What the viewer's parts can do, wired once in ViewerLayout. */
export type Handlers = {
  commentsOpen: boolean;
  setCommentsOpen: (isOpen: boolean) => void;
  onSend: () => void;
  onMore: (button: HTMLElement) => void;
  onReport: (comment: FeedComment) => void;
};

/** Moving between the posts the viewer was opened from. */
export type Navigation = {
  posts: readonly FeedPost[];
  index: number;
  /** Shows another post (desktop buttons, keys and wheel). */
  goTo: (next: number) => void;
  /** Phones and tablets: the post a swipe settled on. */
  settle: (next: number) => void;
};

/** Leaving for a profile closes the viewer; the profile page then shows behind nothing. */
export const closeForNavigation = () => closeOverlay({ isFinal: true });

/** The first photo or video still of a post, for the small copy above the comments sheet. */
export function coverOf(post: FeedPost): { src: string; alt: string } | null {
  const media = post.media[0];
  if (!media) return null;
  return media.kind === 'photo'
    ? { src: media.src, alt: media.alt }
    : { src: media.poster, alt: media.alt };
}
