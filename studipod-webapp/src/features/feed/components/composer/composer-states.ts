import type { FeedMedia, FeedPost } from '../../lib/types';
import { DEFAULT_CROP, DEFAULT_POST_AUDIENCE, type DraftMedia } from './composer-model';
import { EMPTY_POST_DRAFT, type PostDraft } from './post-draft';

/** What the composer opens on top of the draft: a menu, a popup, a step, or a failing share. */
export type PreviewUi = {
  step?: 'compose' | 'crop';
  menu?: 'audience' | 'add';
  dialog?: 'exams' | 'describe' | 'discard';
  /** Opens on the failed share, with its message and Try again. */
  hasShareFailed?: boolean;
};

function fromFeedMedia(media: FeedMedia): DraftMedia {
  const base = {
    id: media.id,
    alt: media.alt,
    sizeBytes: 0,
    status: 'ready' as const,
    progress: 100,
    isObjectUrl: false,
    crop: DEFAULT_CROP,
  };
  return media.kind === 'photo'
    ? { ...base, kind: 'photo', src: media.src }
    : { ...base, kind: 'video', src: media.poster, poster: media.poster, duration: media.duration };
}

/** Edit post starts from the post as it is now. */
export function draftFromPost(post: FeedPost): PostDraft {
  const exams = post.exams && post.exams.length > 0 ? post.exams : DEFAULT_POST_AUDIENCE.exams;
  return {
    ...EMPTY_POST_DRAFT,
    media: post.media.map(fromFeedMedia),
    caption: post.caption,
    audience: { audience: post.audience, exams },
    areCommentsOff: post.areCommentsOff ?? false,
    aspect: post.aspect,
  };
}
