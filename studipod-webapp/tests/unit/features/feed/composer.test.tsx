import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
import { draftFromPost } from '@/features/feed/components/composer/composer-states';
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
import { MY_EXAMS, MY_POSTS, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';
import { createFixtureFeedApi } from '../../../support/mocks/feed/fixture-feed-api';
import { messages } from '@/i18n/messages';

// Uploads, posts and your posting status go to this Feed API fake.
const feed = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/feed/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isFeedLive: () => true,
  feedSource: () => 'http',
  getFeedApi: () => feed.api,
}));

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
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ComposerOverlay />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** Adds one photo and goes through Crop and size, choosing Square. */
async function addPhoto() {
  fireEvent.change(screen.getByTestId('composer-file-input'), {
    target: { files: [file('notes.jpg', 'image/jpeg')] },
  });
  expect(await screen.findByRole('dialog', { name: 'Crop and size' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '1:1 Square' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]!);
}

const fixtureApi = () => feed.api as ReturnType<typeof createFixtureFeedApi>;

function open(overlay: FeedOverlay) {
  act(() => useFeedUi.getState().open(overlay));
}

beforeEach(() => {
  seedSampleFeed();
  feed.api = createFixtureFeedApi();
  search = new URLSearchParams();
  notifySuccess.mockReset();
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedStore.setState({ myPosts: MY_POSTS });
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

  it('blocks sharing an empty post and explains why', () => {
    expect(shareBlocker([], '')).toEqual({ type: 'empty' });
    expect(shareBlocker([], '   ')).toEqual({ type: 'empty' });
    expect(shareBlocker([], 'Hello')).toBeNull();
    expect(mediaMessage([], null)).toBeNull();
    expect(shareBlocker([item({ status: 'tooBig', sizeBytes: 14 * MB })], '')).toEqual({
      type: 'tooBig',
      index: 1,
    });
    expect(mediaMessage([item({ status: 'tooBig', sizeBytes: 14 * MB })], null)).toMatchObject({
      size: '14 MB',
    });
    expect(shareBlocker([item()], '')).toBeNull();
  });

  it('summarises who can see a post', () => {
    expect(summariseAudience({ audience: 'exam', exams: ['Final FRCA'] })).toEqual({
      type: 'oneExam',
      exam: 'Final FRCA',
    });
    expect(
      summariseAudience({ audience: 'exam', exams: MY_EXAMS.slice(0, 2) }, MY_EXAMS).type,
    ).toBe('someExams');
    expect(summariseAudience({ audience: 'exam', exams: MY_EXAMS }, MY_EXAMS)).toEqual({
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
});

describe('New post', () => {
  it('starts empty with Share off and explains why', () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    expect(
      within(dialog).getAllByText('Write something or add a photo or video to share.').length,
    ).toBeGreaterThan(0);
    const share = within(dialog).getByRole('button', { name: 'Share post' }) as HTMLButtonElement;
    expect(share.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Caption'), { target: { value: 'Hello' } });
    // Words on their own are a text post.
    expect(share.disabled).toBe(false);
    expect(within(dialog).getAllByText('5 / 2,000').length).toBe(2);
  });

  it('adds a photo, goes through crop and size, uploads and shares it', async () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    await addPhoto();
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    const share = within(dialog).getByRole('button', { name: 'Share post' }) as HTMLButtonElement;
    await waitFor(() => expect(share.disabled).toBe(false));
    fireEvent.click(share);
    await waitFor(() => expect(useFeedUi.getState().overlay).toBeNull());
    expect(fixtureApi().createPost).toHaveBeenCalledWith(
      expect.objectContaining({
        aspect: '1:1',
        audience: 'exam',
        examIds: ['final-frca'],
        media: [{ uploadId: 'upload-1', alt: '' }],
      }),
    );
    expect(useFeedStore.getState().myPosts[0]).toMatchObject({ authorId: 'me', aspect: '1:1' });
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Post shared',
        description: 'Final FRCA candidates can see it now.',
      }),
    );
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

  it('shows the failed share and succeeds on Try again', async () => {
    fixtureApi().createPost.mockRejectedValueOnce(new Error('offline'));
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Quiz me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Share post' }));
    expect((await screen.findAllByText(/We couldn’t share your post/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(useFeedStore.getState().myPosts).toHaveLength(MY_POSTS.length + 1));
    expect(fixtureApi().createPost).toHaveBeenCalledTimes(2);
  });

  it('describes a photo', async () => {
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    await addPhoto();
    fireEvent.click(screen.getAllByRole('button', { name: /^Photo 1\./ })[0]!);
    const sheet = screen.getByRole('dialog', { name: 'Describe photo 1' });
    fireEvent.change(within(sheet).getByLabelText('Description'), {
      target: { value: 'Doppler notes' },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('button', { name: /Description: Doppler notes/ })).toBeTruthy();
  });

  it('edits your post and marks it Edited', async () => {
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
    await waitFor(() =>
      expect(useFeedStore.getState().myPosts.find((entry) => entry.id === post.id)).toMatchObject({
        caption: 'Updated notes',
        isEdited: true,
      }),
    );
    expect(fixtureApi().updatePost).toHaveBeenCalledWith(
      post.id,
      expect.objectContaining({ caption: 'Updated notes' }),
    );
  });

  it('opens the blocked states', async () => {
    feed.api = createFixtureFeedApi({
      status: { canPost: false, reason: 'emailNotVerified', pausedUntil: null, exams: [] },
    });
    renderComposer();
    open({ kind: 'composer', mode: 'post' });
    expect(await screen.findByRole('dialog', { name: 'Verify your email to post' })).toBeTruthy();
  });
});
