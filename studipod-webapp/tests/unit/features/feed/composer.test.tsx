import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ComposerOverlay } from '@/features/feed/components/composer/composer-overlay';
import {
  applyEdit,
  buildPost,
  formatDuration,
  joinExams,
  mediaKindOf,
  mediaMessage,
  megabytes,
  moveItem,
  nearestAspect,
  PHOTO_MAX_BYTES,
  shareBlocker,
  summariseAudience,
  type DraftMedia,
} from '@/features/feed/components/composer/composer-model';
import {
  COMPOSER_STATES,
  draftFromPost,
  isComposerState,
  previewPostSetup,
} from '@/features/feed/components/composer/composer-states';
import {
  EMPTY_POST_DRAFT,
  isPostDirty,
  postDraftReducer,
} from '@/features/feed/components/composer/post-draft';
import {
  clampTrim,
  coverTime,
  reelFileProblem,
  withVideo,
  EMPTY_REEL_DRAFT,
} from '@/features/feed/components/composer/reel-draft';
import { filesToMedia } from '@/features/feed/components/composer/use-post-draft';
import { nudgeCrop, zoomCrop } from '@/features/feed/components/composer/crop-frame';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi, type FeedOverlay } from '@/features/feed/lib/feed-ui-store';
import { MY_EXAMS, MY_POSTS } from '@/features/feed/lib/sample-feed';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => search,
}));

const INITIAL_FEED = useFeedStore.getState();
const MB = 1024 * 1024;

function file(name: string, type: string, bytes = 1000): File {
  const value = new File(['x'], name, { type });
  Object.defineProperty(value, 'size', { value: bytes });
  return value;
}

function item(overrides: Partial<DraftMedia> = {}): DraftMedia {
  return {
    id: 'a',
    kind: 'photo',
    src: '/a.webp',
    alt: '',
    sizeBytes: 1000,
    status: 'ready',
    progress: 100,
    isObjectUrl: false,
    crop: { x: 50, y: 50, zoom: 1 },
    ...overrides,
  };
}

function renderComposer() {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <ComposerOverlay />
    </NextIntlClientProvider>,
  );
}

function open(overlay: FeedOverlay) {
  act(() => useFeedUi.getState().open(overlay));
}

beforeEach(() => {
  vi.useFakeTimers();
  search = new URLSearchParams();
  notifySuccess.mockReset();
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  let next = 0;
  URL.createObjectURL = vi.fn(() => {
    next += 1;
    return `blob:local/${next}`;
  });
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('composer rules', () => {
  it('accepts JPEG, PNG, WebP, MP4 and MOV only', () => {
    expect(mediaKindOf('image/jpeg')).toBe('photo');
    expect(mediaKindOf('image/webp')).toBe('photo');
    expect(mediaKindOf('video/quicktime')).toBe('video');
    expect(mediaKindOf('application/pdf')).toBeNull();
    expect(mediaKindOf('image/gif')).toBeNull();
  });

  it('keeps too-big files in the post, flags them, and explains wrong types', () => {
    const { items, notice } = filesToMedia([
      file('notes.pdf', 'application/pdf'),
      file('big.jpg', 'image/jpeg', PHOTO_MAX_BYTES + 1),
      file('ok.png', 'image/png'),
    ]);
    expect(notice).toEqual({ type: 'wrongType', name: 'notes.pdf' });
    expect(items.map((entry) => entry.status)).toEqual(['tooBig', 'uploading']);
  });

  it('stops at 10 photos and videos', () => {
    const many = Array.from({ length: 12 }, (_, index) => item({ id: `m${index}` }));
    const draft = postDraftReducer(EMPTY_POST_DRAFT, { type: 'add', items: many, notice: null });
    expect(draft.media).toHaveLength(10);
    expect(draft.notice).toEqual({ type: 'limitReached' });
  });

  it('finishes a simulated upload and can retry a failed one', () => {
    let draft = postDraftReducer(EMPTY_POST_DRAFT, {
      type: 'add',
      items: [item({ status: 'uploading', progress: 0 })],
      notice: null,
    });
    draft = postDraftReducer(draft, { type: 'tick', step: 60 });
    expect(draft.media[0]?.progress).toBe(60);
    draft = postDraftReducer(draft, { type: 'tick', step: 60 });
    expect(draft.media[0]?.status).toBe('ready');
    draft = postDraftReducer(draft, { type: 'fail', id: 'a' });
    expect(shareBlocker(draft.media, '')).toEqual({ type: 'failed', index: 1 });
    draft = postDraftReducer(draft, { type: 'retry', id: 'a' });
    expect(draft.media[0]).toMatchObject({ status: 'uploading', progress: 0 });
  });

  it('caps the caption at 2,000 characters and alt text at 250', () => {
    const draft = postDraftReducer(EMPTY_POST_DRAFT, {
      type: 'caption',
      caption: 'a'.repeat(2_100),
    });
    expect(draft.caption).toHaveLength(2_000);
    const withAlt = postDraftReducer(
      { ...draft, media: [item()] },
      { type: 'alt', id: 'a', alt: 'b'.repeat(300) },
    );
    expect(withAlt.media[0]?.alt).toHaveLength(250);
  });

  it('blocks sharing without a photo or video and explains why', () => {
    expect(shareBlocker([], '')).toEqual({ type: 'empty' });
    expect(shareBlocker([], 'Hello')).toEqual({ type: 'captionOnly' });
    expect(mediaMessage([], 'Hello', null)).toEqual({ type: 'captionOnly' });
    expect(shareBlocker([item({ status: 'tooBig', sizeBytes: 14 * MB })], '')).toEqual({
      type: 'tooBig',
      index: 1,
    });
    expect(mediaMessage([item({ status: 'tooBig', sizeBytes: 14 * MB })], '', null)).toMatchObject({
      size: '14 MB',
    });
    expect(shareBlocker([item()], '')).toBeNull();
  });

  it('summarises who can see a post', () => {
    expect(summariseAudience({ audience: 'exam', exams: ['Final FRCA'] })).toEqual({
      type: 'oneExam',
      exam: 'Final FRCA',
    });
    expect(summariseAudience({ audience: 'exam', exams: MY_EXAMS.slice(0, 2) }).type).toBe(
      'someExams',
    );
    expect(summariseAudience({ audience: 'exam', exams: MY_EXAMS })).toEqual({
      type: 'allExams',
      count: MY_EXAMS.length,
    });
    expect(summariseAudience({ audience: 'partners', exams: [] }).type).toBe('partners');
    expect(joinExams(['Final FRCA', 'Primary FRCA', 'MRCP Part 1'])).toBe(
      'Final FRCA, Primary FRCA and MRCP Part 1',
    );
  });

  it('formats sizes and lengths, picks the nearest size and reorders', () => {
    expect(megabytes(14 * MB)).toBe('14 MB');
    expect(formatDuration(42)).toBe('0:42');
    expect(formatDuration(90)).toBe('1:30');
    expect(nearestAspect(1.7)).toBe('16:9');
    expect(nearestAspect(0.82)).toBe('4:5');
    expect(nearestAspect(undefined)).toBe('4:5');
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('moves and zooms a crop within its limits', () => {
    expect(nudgeCrop({ x: 50, y: 50, zoom: 1 }, 100, 0).x).toBe(0);
    expect(zoomCrop({ x: 50, y: 50, zoom: 2.95 }, 0.1).zoom).toBe(3);
    expect(zoomCrop({ x: 50, y: 50, zoom: 1 }, -0.1).zoom).toBe(1);
  });

  it('builds a new post and an edited one', () => {
    const fields = {
      caption: ' Hi ',
      media: [],
      aspect: '1:1' as const,
      audience: { audience: 'everyone' as const, exams: [] },
      areCommentsOff: true,
    };
    const post = buildPost({ ...fields, id: 'p1' });
    expect(post).toMatchObject({
      id: 'p1',
      authorId: 'me',
      caption: 'Hi',
      ago: 'Just now',
      areCommentsOff: true,
      exams: undefined,
    });
    const edited = applyEdit(MY_POSTS[0]!, fields);
    expect(edited).toMatchObject({
      id: MY_POSTS[0]!.id,
      isEdited: true,
      likeCount: MY_POSTS[0]!.likeCount,
    });
    expect(isPostDirty(draftFromPost(MY_POSTS[0]!), draftFromPost(MY_POSTS[0]!))).toBe(false);
  });

  it('trims reels to 90 seconds and checks reel files', () => {
    const draft = withVideo(EMPTY_REEL_DRAFT, {
      src: null,
      poster: '/p.webp',
      durationSeconds: 130,
      name: 'v',
      isObjectUrl: false,
    });
    expect(draft.end).toBe(90);
    expect(clampTrim(130, 50, 90, 'start')).toEqual({ start: 50, end: 90 });
    expect(clampTrim(130, 0, 120, 'end')).toEqual({ start: 30, end: 120 });
    expect(coverTime({ ...draft, start: 0, end: 40 }, 4)).toBe(40);
    expect(reelFileProblem(file('a.png', 'image/png'))?.type).toBe('wrongType');
    expect(reelFileProblem(file('a.mp4', 'video/mp4', 101 * MB))?.type).toBe('tooBig');
    expect(reelFileProblem(file('a.mp4', 'video/mp4'))).toBeNull();
  });

  it('knows every preview state', () => {
    expect(isComposerState('uploadFailed')).toBe(true);
    expect(isComposerState('nope')).toBe(false);
    expect(previewPostSetup('uploadFailed').draft.media[2]?.status).toBe('failed');
    expect(previewPostSetup('couldntShare').ui.failNextShare).toBe(true);
    expect(COMPOSER_STATES.length).toBeGreaterThan(20);
  });
});

describe('New post', () => {
  it('starts empty with Share off and explains why', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    expect(
      within(dialog).getAllByText('Add at least one photo or video to share.').length,
    ).toBeGreaterThan(0);
    const share = within(dialog).getByRole('button', { name: 'Share post' }) as HTMLButtonElement;
    expect(share.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Caption'), { target: { value: 'Hello' } });
    expect(
      within(dialog).getByText('Add at least one photo or video. Posts can’t be text only.'),
    ).toBeTruthy();
    expect(within(dialog).getAllByText('5 / 2,000').length).toBe(2);
  });

  it('adds a photo, goes through crop and size, uploads and shares it', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    const input = screen.getByTestId('composer-file-input');
    fireEvent.change(input, { target: { files: [file('notes.jpg', 'image/jpeg')] } });
    expect(screen.getByRole('dialog', { name: 'Crop and size' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1:1 Square' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    expect(
      within(dialog).getAllByText('Share post is ready when the upload finishes.').length,
    ).toBeGreaterThan(0);
    act(() => vi.advanceTimersByTime(2_000));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Share post' }));
    act(() => vi.advanceTimersByTime(1_000));
    const shared = useFeedStore.getState().myPosts[0];
    expect(shared).toMatchObject({
      authorId: 'me',
      aspect: '1:1',
      audience: 'exam',
      ago: 'Just now',
    });
    expect(shared?.media[0]).toMatchObject({ kind: 'photo', src: 'blob:local/1' });
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Post shared',
        description: 'Final FRCA candidates can see it now.',
      }),
    );
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  it('explains a wrong file type', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    fireEvent.change(screen.getByTestId('composer-file-input'), {
      target: { files: [file('anaesthesia-notes.pdf', 'application/pdf')] },
    });
    expect(
      screen.getByText(
        '“anaesthesia-notes.pdf” can’t be added. Use JPEG, PNG or WebP photos, or MP4 or MOV videos.',
      ),
    ).toBeTruthy();
  });

  it('asks before discarding changes', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const alert = screen.getByRole('alertdialog', { name: 'Discard this post?' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Discard' }));
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  it('shows the failed share and succeeds on Try again', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post', preview: 'couldntShare' });
    fireEvent.click(screen.getByRole('button', { name: 'Share post' }));
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.getAllByText(/We couldn’t share your post/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    act(() => vi.advanceTimersByTime(1_000));
    expect(useFeedStore.getState().myPosts).toHaveLength(MY_POSTS.length + 1);
  });

  it('describes a photo', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post', preview: 'filled' });
    fireEvent.click(screen.getAllByRole('button', { name: /^Photo 1\./ })[0]!);
    const sheet = screen.getByRole('dialog', { name: 'Describe photo 1' });
    fireEvent.change(within(sheet).getByLabelText('Description'), {
      target: { value: 'Doppler notes' },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('button', { name: /Description: Doppler notes/ })).toBeTruthy();
  });

  it('edits your post and marks it Edited', () => {
    const post = MY_POSTS[0]!;
    renderComposer();
    open({ kind: 'composer', mode: 'post', editPostId: post.id });
    const dialog = screen.getByRole('dialog', { name: 'Edit post' });
    expect((within(dialog).getByLabelText('Caption') as HTMLTextAreaElement).value).toBe(
      post.caption,
    );
    fireEvent.change(within(dialog).getByLabelText('Caption'), {
      target: { value: 'Updated notes' },
    });
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Save changes' }).at(-1)!);
    act(() => vi.advanceTimersByTime(1_000));
    expect(useFeedStore.getState().myPosts.find((entry) => entry.id === post.id)).toMatchObject({
      caption: 'Updated notes',
      isEdited: true,
    });
  });

  it('opens the state named in the address', () => {
    search = new URLSearchParams('composer=uploadFailed');
    renderComposer();
    expect(useFeedUi.getState().overlay).toMatchObject({
      kind: 'composer',
      preview: 'uploadFailed',
    });
    expect(
      screen.getByText('Photo 3 didn’t upload. Check your connection and try again.'),
    ).toBeTruthy();
  });

  it('opens the blocked states', () => {
    search = new URLSearchParams('composer=verifyEmail');
    renderComposer();
    expect(screen.getByRole('dialog', { name: 'Verify your email to post' })).toBeTruthy();
  });
});

describe('New reel', () => {
  it('needs a video, then shares the reel with the partners toast', () => {
    globalThis.__mediaMatches = false;
    renderComposer();
    open({ kind: 'composer', mode: 'reel' });
    const nextButtons = screen.getAllByRole('button', { name: 'Next' }) as HTMLButtonElement[];
    expect(nextButtons.every((button) => button.disabled)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Video, 0:58' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]!);
    expect(
      screen.getByRole('slider', { name: 'End of the reel' }).getAttribute('aria-valuenow'),
    ).toBe('58');
    fireEvent.keyDown(screen.getByRole('slider', { name: 'End of the reel' }), { key: 'PageDown' });
    expect(
      screen.getByRole('slider', { name: 'End of the reel' }).getAttribute('aria-valuenow'),
    ).toBe('53');
    fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]!);
    fireEvent.change(screen.getByLabelText('Caption'), {
      target: { value: 'Doppler in 40 seconds' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Share' })[0]!);
    act(() => vi.advanceTimersByTime(1_000));
    const reel = useFeedStore.getState().myPosts[0];
    expect(reel?.media[0]).toMatchObject({ kind: 'video', isReel: true, duration: '0:53' });
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Reel shared. Your partners will see it in Partner reels.',
        description: 'Your study partners can see it now.',
      }),
    );
  });
});
