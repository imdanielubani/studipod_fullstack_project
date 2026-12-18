import { getFeedApi, type ApiAudience, type EditedMedia } from '../../api';
import { rememberPosts } from '../../hooks/use-feed-queries';
import { noteServerTime } from '../../lib/feed-clock';
import type { FeedPost } from '../../lib/types';
import { resolveAspect } from './composer-model';
import { examIdsFor } from './composer-exams';
import type { PostDraft } from './post-draft';
import type { ReelDraft } from './reel-draft';

/**
 * Sharing and saving with the API (POST /v1/feed/posts, /v1/feed/reels and PATCH a post).
 * Each answer is remembered in the Feed cache and returned as the post the Feed shows.
 */

type MyExams = readonly { id: string; name: string }[];

function audienceFields(
  choice: PostDraft['audience'],
  myExams: MyExams,
): { audience: ApiAudience; examIds: string[] } {
  return {
    audience: choice.audience,
    examIds: choice.audience === 'exam' ? examIdsFor(choice.exams, myExams) : [],
  };
}

/** Shares a new post from files that have finished uploading. */
export async function sharePost(draft: PostDraft, myExams: MyExams): Promise<FeedPost> {
  const view = await getFeedApi().createPost({
    caption: draft.caption.trim(),
    ...audienceFields(draft.audience, myExams),
    aspect: resolveAspect(draft.aspect, draft.media),
    commentsOff: draft.areCommentsOff,
    media: draft.media.flatMap((item) =>
      item.uploadId ? [{ uploadId: item.uploadId, alt: item.alt.trim() }] : [],
    ),
  });
  // It went live as the server answered: its time is the server's "now".
  noteServerTime(view.postedAt);
  return rememberPosts([view]).posts[0]!;
}

/**
 * The photos and videos to send when they changed (added, removed or moved): the full list,
 * existing ones by id and new ones by upload. Undefined when only their words changed.
 */
export function editedMedia(post: FeedPost, draft: PostDraft): EditedMedia[] | undefined {
  const isSame =
    draft.media.length === post.media.length &&
    draft.media.every((item, index) => !item.uploadId && item.id === post.media[index]?.id);
  if (isSame) return undefined;
  return draft.media.map((item) =>
    item.uploadId
      ? { uploadId: item.uploadId, alt: item.alt.trim() }
      : { mediaId: item.id, alt: item.alt.trim() },
  );
}

/**
 * Saves Edit post: the caption, who sees it, comments, and the photos and videos (added,
 * removed or moved, with their descriptions), or only the descriptions that changed.
 */
export async function saveEdit(
  post: FeedPost,
  draft: PostDraft,
  myExams: MyExams,
): Promise<FeedPost> {
  const media = editedMedia(post, draft);
  const before = new Map(post.media.map((item) => [item.id, item]));
  const alts = media
    ? []
    : draft.media.flatMap((item) => {
        const original = before.get(item.id);
        if (!original || original.kind !== 'photo' || original.alt === item.alt) return [];
        return [{ mediaId: item.id, alt: item.alt.trim() }];
      });
  const view = await getFeedApi().updatePost(post.id, {
    caption: draft.caption.trim(),
    ...audienceFields(draft.audience, myExams),
    commentsOff: draft.areCommentsOff,
    ...(alts.length ? { alts } : {}),
    ...(media ? { media } : {}),
  });
  return rememberPosts([view]).posts[0]!;
}

/** Shares a reel: the uploaded video, played between the trim handles. */
export async function shareReel(
  draft: ReelDraft,
  uploadId: string,
  myExams: MyExams,
): Promise<FeedPost> {
  const view = await getFeedApi().createReel({
    uploadId,
    caption: draft.caption.trim(),
    ...audienceFields(draft.audience, myExams),
    commentsOff: draft.areCommentsOff,
    startMs: Math.round(draft.start * 1000),
    endMs: Math.round(draft.end * 1000),
  });
  noteServerTime(view.postedAt);
  return rememberPosts([view]).posts[0]!;
}
