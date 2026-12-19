import {
  ALT_MAX,
  CAPTION_MAX,
  DEFAULT_CROP,
  DEFAULT_POST_AUDIENCE,
  MAX_MEDIA,
  moveItem,
  type AspectChoice,
  type AudienceChoice,
  type Crop,
  type DraftMedia,
  type Notice,
} from './composer-model';

/** Everything in a post being written or edited. Updated only by `postDraftReducer`. */
export type PostDraft = {
  media: readonly DraftMedia[];
  caption: string;
  audience: AudienceChoice;
  areCommentsOff: boolean;
  aspect: AspectChoice;
  notice: Notice | null;
};

export const EMPTY_POST_DRAFT: PostDraft = {
  media: [],
  caption: '',
  audience: DEFAULT_POST_AUDIENCE,
  areCommentsOff: false,
  aspect: 'original',
  notice: null,
};

export type PostDraftAction =
  | { type: 'add'; items: readonly DraftMedia[]; notice: Notice | null }
  | { type: 'remove'; id: string }
  | { type: 'move'; id: string; to: number }
  | { type: 'alt'; id: string; alt: string }
  | { type: 'caption'; caption: string }
  | { type: 'audience'; audience: AudienceChoice }
  | { type: 'comments'; areCommentsOff: boolean }
  | { type: 'aspect'; aspect: AspectChoice }
  | { type: 'crop'; id: string; crop: Crop }
  | { type: 'ratio'; id: string; ratio: number }
  | { type: 'video'; id: string; poster: string | null; duration: string }
  | { type: 'tick'; step: number }
  | { type: 'preparing'; id: string; progress: number }
  | { type: 'fail'; id: string }
  | { type: 'progress'; id: string; progress: number }
  | { type: 'sent'; id: string }
  | { type: 'uploaded'; id: string; uploadId: string }
  | { type: 'tooBig'; id: string }
  | { type: 'retry'; id: string }
  | { type: 'notice'; notice: Notice | null };

const update = (
  media: readonly DraftMedia[],
  id: string,
  change: (item: DraftMedia) => DraftMedia,
): readonly DraftMedia[] => media.map((item) => (item.id === id ? change(item) : item));

/** Moves every uploading file on by `step` percent; finished ones become ready. */
function tick(media: readonly DraftMedia[], step: number): readonly DraftMedia[] {
  return media.map((item) => {
    if (item.status !== 'uploading') return item;
    const progress = Math.min(100, item.progress + step);
    return progress >= 100 ? { ...item, progress: 100, status: 'ready' } : { ...item, progress };
  });
}

export function postDraftReducer(draft: PostDraft, action: PostDraftAction): PostDraft {
  switch (action.type) {
    case 'add': {
      const room = Math.max(0, MAX_MEDIA - draft.media.length);
      const items = action.items.slice(0, room);
      const isOverLimit = action.items.length > room;
      return {
        ...draft,
        media: [...draft.media, ...items],
        notice: isOverLimit ? { type: 'limitReached' } : action.notice,
      };
    }
    case 'remove':
      return { ...draft, media: draft.media.filter((item) => item.id !== action.id), notice: null };
    case 'move': {
      const from = draft.media.findIndex((item) => item.id === action.id);
      return { ...draft, media: moveItem(draft.media, from, action.to) };
    }
    case 'alt':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          alt: action.alt.slice(0, ALT_MAX),
        })),
      };
    case 'caption':
      return { ...draft, caption: action.caption.slice(0, CAPTION_MAX) };
    case 'audience':
      return { ...draft, audience: action.audience };
    case 'comments':
      return { ...draft, areCommentsOff: action.areCommentsOff };
    case 'aspect':
      return {
        ...draft,
        aspect: action.aspect,
        media: draft.media.map((item) => ({ ...item, crop: DEFAULT_CROP })),
      };
    case 'crop':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({ ...item, crop: action.crop })),
      };
    case 'ratio':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({ ...item, ratio: action.ratio })),
      };
    case 'video':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          poster: action.poster ?? item.poster,
          duration: action.duration,
        })),
      };
    case 'tick':
      return { ...draft, media: tick(draft.media, action.step) };
    case 'fail':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          status: 'failed',
          isPreparing: false,
          isFinishing: false,
        })),
      };
    case 'preparing':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) =>
          item.status === 'uploading'
            ? { ...item, progress: action.progress, isPreparing: true, isFinishing: false }
            : item,
        ),
      };
    case 'progress':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) =>
          item.status === 'uploading'
            ? { ...item, progress: action.progress, isPreparing: false, isFinishing: false }
            : item,
        ),
      };
    case 'sent':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) =>
          item.status === 'uploading'
            ? { ...item, progress: 100, isPreparing: false, isFinishing: true }
            : item,
        ),
      };
    case 'uploaded':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          status: 'ready',
          progress: 100,
          isPreparing: false,
          isFinishing: false,
          uploadId: action.uploadId,
        })),
      };
    case 'tooBig':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          status: 'tooBig',
          isPreparing: false,
          isFinishing: false,
        })),
      };
    case 'retry':
      return {
        ...draft,
        media: update(draft.media, action.id, (item) => ({
          ...item,
          status: 'uploading',
          progress: 0,
          isPreparing: false,
          isFinishing: false,
        })),
      };
    case 'notice':
      return { ...draft, notice: action.notice };
    default:
      return draft;
  }
}

/** Whether leaving now would lose anything (Discard asks first). */
export function isPostDirty(draft: PostDraft, initial: PostDraft): boolean {
  return (
    draft.caption !== initial.caption ||
    draft.media.length !== initial.media.length ||
    draft.media.some(
      (item, index) =>
        item.id !== initial.media[index]?.id || item.alt !== initial.media[index]?.alt,
    ) ||
    draft.areCommentsOff !== initial.areCommentsOff ||
    draft.audience.audience !== initial.audience.audience ||
    draft.audience.exams.join('|') !== initial.audience.exams.join('|') ||
    draft.aspect !== initial.aspect
  );
}
