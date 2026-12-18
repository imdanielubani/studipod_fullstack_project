import { invalidField } from './feed.errors';

/** One item of the edited post's media list: an existing photo or video, or a new upload. */
export interface MediaEditItem {
  readonly mediaId?: string;
  readonly uploadId?: string;
  readonly alt: string;
}

/** A photo or video the post has now, in position order. */
export interface ExistingMedia {
  readonly id: string;
  readonly fileKey: string;
  readonly posterKey: string | null;
}

export interface MediaEditPlan {
  /** Photos and videos that stay, with their new place (1-based) and words. */
  readonly keep: readonly { id: string; position: number; description: string | null }[];
  /** Uploads to add, with their place and words. */
  readonly add: readonly { uploadId: string; position: number; description: string | null }[];
  /** Photos and videos left out: deleted with their files. */
  readonly removed: readonly ExistingMedia[];
  /** Something was added, removed or moved (new words alone don't count). */
  readonly changed: boolean;
}

/**
 * Works out how to turn the post's `existing` media into `items` (the full list after the
 * change). Refuses an item without exactly one id, an id that isn't in the post, and repeats.
 */
export function planMediaEdit(
  existing: readonly ExistingMedia[],
  items: readonly MediaEditItem[],
): MediaEditPlan {
  const byId = new Map(existing.map((media) => [media.id, media]));
  const seen = new Set<string>();
  const keep: { id: string; position: number; description: string | null }[] = [];
  const add: { uploadId: string; position: number; description: string | null }[] = [];
  items.forEach((item, index) => {
    const id = item.mediaId ?? item.uploadId;
    if (!id || (item.mediaId && item.uploadId)) {
      throw invalidField(
        'media',
        'exactlyOne',
        'Give each photo or video a mediaId or an uploadId.',
      );
    }
    if (seen.has(id)) {
      throw invalidField('media', 'unique', 'Each photo or video can be added once.');
    }
    seen.add(id);
    const position = index + 1;
    const description = item.alt.trim() || null;
    if (item.mediaId) {
      if (!byId.has(item.mediaId)) {
        throw invalidField('media', 'mediaId', 'This photo or video isn’t in the post.');
      }
      keep.push({ id: item.mediaId, position, description });
    } else {
      add.push({ uploadId: id, position, description });
    }
  });
  const kept = new Set(keep.map((media) => media.id));
  const removed = existing.filter((media) => !kept.has(media.id));
  const sameOrder =
    add.length === 0 &&
    removed.length === 0 &&
    keep.every((media, index) => existing[index]?.id === media.id);
  return { keep, add, removed, changed: !sameOrder };
}
