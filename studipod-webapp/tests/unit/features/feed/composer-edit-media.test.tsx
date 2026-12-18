import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ToastModule from '@/components/ui/toast';
import type * as FeedApiModule from '@/features/feed/api';
import type * as ComposerExamsModule from '@/features/feed/components/composer/composer-exams';
import type { ApiPost, FeedApi, UploadOptions } from '@/features/feed/api';
import type { FeedPost } from '@/features/feed/lib/types';
import { messages } from '@/i18n/messages';

// Editing a post's photos and videos, and cancelling a reel upload, with the API.
const api = {
  upload: vi.fn(),
  createReel: vi.fn(),
  updatePost: vi.fn(),
};
const toastError = vi.fn();

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => true,
    feedSource: () => 'http',
    getFeedApi: () => api as unknown as FeedApi,
  };
});

vi.mock('@/features/feed/components/composer/composer-exams', async (importOriginal) => {
  const actual = await importOriginal<typeof ComposerExamsModule>();
  return {
    ...actual,
    usePostingStatus: () => undefined,
    useMyExams: () => [],
    useMyExamNames: () => [],
    useRefreshAfterShare: () => () => undefined,
  };
});

vi.mock('@/components/ui/toast', async (importOriginal) => {
  const actual = await importOriginal<typeof ToastModule>();
  return { ...actual, notify: { ...actual.notify, error: toastError, success: vi.fn() } };
});

const { editedMedia, saveEdit } = await import('@/features/feed/components/composer/live-share');
const { usePostDraft } = await import('@/features/feed/components/composer/use-post-draft');
const { draftFromPost } = await import('@/features/feed/components/composer/composer-states');
const { PostComposer } = await import('@/features/feed/components/composer/post-composer');
const { ReelComposer } = await import('@/features/feed/components/composer/reel-composer');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');

const INITIAL_FEED = useFeedStore.getState();

const POST: FeedPost = {
  id: 'post-1',
  authorId: 'me',
  caption: 'Notes',
  media: [
    { id: 'm1', kind: 'photo', src: '/one.webp', alt: 'One' },
    { id: 'm2', kind: 'photo', src: '/two.webp', alt: 'Two' },
    { id: 'm3', kind: 'video', poster: '/three.webp', alt: '', duration: '0:20' },
  ],
  aspect: '4:5',
  audience: 'everyone',
  ago: 'Just now',
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  comments: [],
};

function apiPost(overrides: Partial<ApiPost> = {}): ApiPost {
  return {
    id: 'post-1',
    kind: 'post',
    author: {
      id: 'author-1',
      fullName: 'Amara Nwosu',
      initials: 'AN',
      avatarUrl: null,
      profession: 'Medical doctor',
      exam: 'Final FRCA',
      relationship: 'you',
    },
    caption: 'Notes',
    media: [],
    video: null,
    aspect: '4:5',
    audience: 'everyone',
    exams: [],
    postedAt: new Date().toISOString(),
    likeCount: 0,
    isLiked: false,
    likedBy: null,
    commentCount: 0,
    shareCount: 0,
    isSaved: false,
    isEdited: true,
    commentsOff: false,
    isSeen: true,
    status: 'live',
    moderation: null,
    previewComments: [],
    ...overrides,
  };
}

const photo = (name = 'new.png') => new File(['png'], name, { type: 'image/png' });
const video = () => new File(['mp4'], 'clip.mp4', { type: 'video/mp4' });

function withIntl(children: React.ReactNode) {
  return (
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  toastError.mockReset();
  useFeedStore.setState(INITIAL_FEED, true);
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Edit post photos and videos with the API', () => {
  it('sends nothing about the files when only their order and set are the same', () => {
    expect(editedMedia(POST, draftFromPost(POST))).toBeUndefined();
  });

  it('sends the full list when files are removed, moved or added', async () => {
    const { result } = renderHook(() => usePostDraft(draftFromPost(POST), false, true));
    let finish: (value: { id: string }) => void = () => undefined;
    api.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => result.current.remove(result.current.draft.media[1]!));
    act(() => result.current.dispatch({ type: 'move', id: 'm3', to: 0 }));
    act(() => {
      result.current.addFiles([photo()]);
    });
    await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    await act(async () => finish({ id: 'upload-1' }));
    const added = result.current.draft.media[2]!;
    act(() => result.current.dispatch({ type: 'alt', id: added.id, alt: ' New notes ' }));

    expect(editedMedia(POST, result.current.draft)).toEqual([
      { mediaId: 'm3', alt: '' },
      { mediaId: 'm1', alt: 'One' },
      { uploadId: 'upload-1', alt: 'New notes' },
    ]);

    api.updatePost.mockResolvedValue(apiPost());
    const saved = await saveEdit(POST, result.current.draft, []);
    expect(api.updatePost).toHaveBeenCalledWith('post-1', {
      caption: 'Notes',
      audience: 'everyone',
      examIds: [],
      commentsOff: false,
      media: [
        { mediaId: 'm3', alt: '' },
        { mediaId: 'm1', alt: 'One' },
        { uploadId: 'upload-1', alt: 'New notes' },
      ],
    });
    expect(saved).toMatchObject({ id: 'post-1', isEdited: true });
  });

  it('lets Edit post remove and add files but not change the size', () => {
    useFeedStore.setState({ myPosts: [POST] });
    render(
      withIntl(
        <PostComposer
          open
          editPostId="post-1"
          onClose={() => undefined}
          onClosed={() => undefined}
        />,
      ),
    );
    expect(screen.getByRole('dialog', { name: 'Edit post' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove photo 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a photo or video' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crop and size' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
    expect(screen.queryByRole('button', { name: 'Remove video 3' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove video 2' })).toBeTruthy();
  });
});

describe('Cancel while a reel uploads', () => {
  /** Chooses a video, goes to the details and presses Share reel. */
  async function startSharing(): Promise<AbortSignal> {
    let signal: AbortSignal | undefined;
    api.upload.mockImplementation((_file: Blob, _name: string, options: UploadOptions) => {
      signal = options.signal;
      options.onProgress?.(0.4);
      return new Promise((resolve, reject) => {
        lateFinish = resolve;
        lateFail = reject;
      });
    });
    render(withIntl(<ReelComposer open onClose={onClose} onClosed={() => undefined} />));
    fireEvent.change(screen.getByTestId('composer-file-input'), {
      target: { files: [video()] },
    });
    await waitFor(() =>
      expect(
        (screen.getAllByRole('button', { name: 'Next' })[0] as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Share reel' }));
    await waitFor(() => expect(signal).toBeDefined());
    await waitFor(() =>
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40'),
    );
    return signal!;
  }

  let lateFinish: (value: { id: string }) => void = () => undefined;
  let lateFail: (error: unknown) => void = () => undefined;
  const onClose = vi.fn();

  beforeEach(() => {
    onClose.mockReset();
  });

  it('stops the upload, clears the progress and the video, and a late finish is ignored', async () => {
    const signal = await startSharing();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(signal.aborted).toBe(true);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Add a video to continue.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => lateFinish({ id: 'upload-late' }));
    expect(api.createReel).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Add a video to continue.')).toBeTruthy();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('says nothing when the cancelled upload ends with an abort', async () => {
    await startSharing();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => lateFail(new DOMException('Aborted', 'AbortError')));
    expect(toastError).not.toHaveBeenCalled();
    expect(api.createReel).not.toHaveBeenCalled();
    expect(screen.getByText('Add a video to continue.')).toBeTruthy();
  });

  it('offers Cancel upload on phones beside the progress', async () => {
    const signal = await startSharing();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload' }));
    expect(signal.aborted).toBe(true);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
