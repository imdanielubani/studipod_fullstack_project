import { FEED_PHOTOS, MY_EXAMS } from '../../lib/sample-feed';
import type { FeedMedia, FeedPost } from '../../lib/types';
import {
  DEFAULT_CROP,
  DEFAULT_POST_AUDIENCE,
  MAX_MEDIA,
  type AspectChoice,
  type DraftMedia,
} from './composer-model';
import { EMPTY_POST_DRAFT, type PostDraft } from './post-draft';

/**
 * Every state of New post, Edit post and New reel can be opened straight from the address
 * bar with `?composer=<state>` (design review and states the sample data can't reach, such
 * as a failed upload). These are the supported values.
 */
export const COMPOSER_STATES = [
  'empty',
  'filled',
  'addMenu',
  'whoCanSee',
  'chooseExams',
  'allExams',
  'sharedToSome',
  'sharedToAll',
  'captionOnly',
  'photoTooBig',
  'wrongType',
  'limit',
  'uploading',
  'uploadFailed',
  'describe',
  'discard',
  'couldntShare',
  'crop',
  'crop11',
  'crop169',
  'edit',
  'verifyEmail',
  'cantPost',
  'reel',
  'reelEdit',
  'reelDetails',
] as const;

export type ComposerState = (typeof COMPOSER_STATES)[number];

export function isComposerState(value: string | null | undefined): value is ComposerState {
  return !!value && (COMPOSER_STATES as readonly string[]).includes(value);
}

export const REEL_STATES: readonly ComposerState[] = ['reel', 'reelEdit', 'reelDetails'];
export const BLOCKED_STATES: readonly ComposerState[] = ['verifyEmail', 'cantPost'];

export const SAMPLE_CAPTION =
  'My notes from tonight’s physics session with Sarah Kelly: Doppler, the oxygen cascade and a page of practice questions. Corrections welcome.';
export const SAMPLE_REEL_CAPTION =
  'Doppler in 40 seconds. The one diagram that finally made it click for me.';
const CAPTION_ONLY = 'Anyone else studying Doppler tonight? Happy to quiz each other.';
const SAMPLE_ALT = 'Handwritten one-page summary of the Doppler equation with a labelled waveform.';

const MB = 1024 * 1024;

function sampleMedia(index: number, kind: 'photo' | 'video' = 'photo'): DraftMedia {
  const photos = [FEED_PHOTOS.ultrasound, FEED_PHOTOS.cardiacOutput, FEED_PHOTOS.ultrasound];
  const src = photos[index % photos.length] as string;
  return {
    id: `sample-${index}`,
    kind,
    src,
    poster: kind === 'video' ? src : undefined,
    duration: kind === 'video' ? '0:42' : undefined,
    alt: '',
    sizeBytes: 2 * MB,
    status: 'ready',
    progress: 100,
    isObjectUrl: false,
    ratio: 4 / 5,
    crop: DEFAULT_CROP,
  };
}

/** The three files of the design's filled post: two photos and a 0:42 video. */
function threeItems(): DraftMedia[] {
  return [sampleMedia(0), sampleMedia(1), sampleMedia(2, 'video')];
}

function withThird(change: Partial<DraftMedia>): DraftMedia[] {
  const items = threeItems();
  return [
    items[0] as DraftMedia,
    items[1] as DraftMedia,
    { ...(items[2] as DraftMedia), ...change },
  ];
}

const filled = (overrides: Partial<PostDraft> = {}): PostDraft => ({
  ...EMPTY_POST_DRAFT,
  media: threeItems(),
  caption: SAMPLE_CAPTION,
  ...overrides,
});

/** What a state opens on top of the draft: a menu, a popup, a step, or a failing share. */
export type PreviewUi = {
  step?: 'compose' | 'crop';
  menu?: 'audience' | 'add';
  dialog?: 'exams' | 'describe' | 'discard';
  /** Opens on the failed share, with its message and Try again. */
  hasShareFailed?: boolean;
  /** Holds a pretend upload where it is, so the uploading state stays on screen. */
  isUploadPaused?: boolean;
};

function aspectFor(state: ComposerState): AspectChoice {
  if (state === 'crop11') return '1:1';
  if (state === 'crop169') return '16:9';
  return '4:5';
}

/** The draft and screen a post state starts with. */
export function previewPostSetup(state: ComposerState): { draft: PostDraft; ui: PreviewUi } {
  switch (state) {
    case 'empty':
      return { draft: EMPTY_POST_DRAFT, ui: {} };
    case 'addMenu':
      return { draft: filled(), ui: { menu: 'add' } };
    case 'whoCanSee':
      return { draft: filled(), ui: { menu: 'audience' } };
    case 'chooseExams':
      return { draft: filled(), ui: { dialog: 'exams' } };
    case 'allExams':
      return {
        draft: filled({ audience: { audience: 'exam', exams: MY_EXAMS } }),
        ui: { dialog: 'exams' },
      };
    case 'sharedToSome':
      return {
        draft: filled({ audience: { audience: 'exam', exams: MY_EXAMS.slice(0, 2) } }),
        ui: {},
      };
    case 'sharedToAll':
      return { draft: filled({ audience: { audience: 'exam', exams: MY_EXAMS } }), ui: {} };
    case 'captionOnly':
      return { draft: { ...EMPTY_POST_DRAFT, caption: CAPTION_ONLY }, ui: {} };
    case 'photoTooBig':
      return {
        draft: filled({
          media: withThird({ kind: 'photo', status: 'tooBig', sizeBytes: 14 * MB }),
        }),
        ui: {},
      };
    case 'wrongType':
      return {
        draft: filled({ notice: { type: 'wrongType', name: 'anaesthesia-notes.pdf' } }),
        ui: {},
      };
    case 'limit':
      return {
        draft: filled({
          media: Array.from({ length: MAX_MEDIA }, (_, index) =>
            sampleMedia(index, index === 2 ? 'video' : 'photo'),
          ),
        }),
        ui: {},
      };
    case 'uploading':
      return {
        draft: filled({ media: withThird({ kind: 'photo', status: 'uploading', progress: 64 }) }),
        ui: { isUploadPaused: true },
      };
    case 'uploadFailed':
      return {
        draft: filled({ media: withThird({ kind: 'photo', status: 'failed', progress: 40 }) }),
        ui: {},
      };
    case 'describe': {
      const items = threeItems();
      return {
        draft: filled({
          media: [{ ...(items[0] as DraftMedia), alt: SAMPLE_ALT }, ...items.slice(1)],
        }),
        ui: { dialog: 'describe' },
      };
    }
    case 'discard':
      return { draft: filled(), ui: { dialog: 'discard' } };
    case 'couldntShare':
      return { draft: filled(), ui: { hasShareFailed: true } };
    case 'crop':
    case 'crop11':
    case 'crop169':
      return {
        draft: filled({
          media: [...threeItems(), { ...sampleMedia(3), src: FEED_PHOTOS.oralPractice }],
          aspect: aspectFor(state),
        }),
        ui: { step: 'crop' },
      };
    default:
      return { draft: filled(), ui: {} };
  }
}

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
