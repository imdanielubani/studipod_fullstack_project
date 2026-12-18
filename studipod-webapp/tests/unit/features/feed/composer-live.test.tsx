import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiPost, FeedApi, UploadOptions } from '@/features/feed/api';
import { ApiError } from '@/lib/api/api-error';

// The composer with the API: every Feed call goes to this fake.
const api = {
  upload: vi.fn(),
  createPost: vi.fn(),
  createReel: vi.fn(),
  updatePost: vi.fn(),
};

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => true,
    feedSource: () => 'http',
    getFeedApi: () => api as unknown as FeedApi,
  };
});

const { examIdsFor } = await import('@/features/feed/components/composer/composer-exams');
const { sharePost, saveEdit, shareReel } =
  await import('@/features/feed/components/composer/live-share');
const { dataUrlToBlob, failedStatus } =
  await import('@/features/feed/components/composer/live-upload');
const { usePostDraft } = await import('@/features/feed/components/composer/use-post-draft');
const { EMPTY_POST_DRAFT } = await import('@/features/feed/components/composer/post-draft');
const { EMPTY_REEL_DRAFT } = await import('@/features/feed/components/composer/reel-draft');
const { DEFAULT_POST_AUDIENCE } =
  await import('@/features/feed/components/composer/composer-model');

const EXAMS = [
  { id: 'gb-final-frca', name: 'Final FRCA' },
  { id: 'gb-primary-frca', name: 'Primary FRCA' },
];

function apiPost(overrides: Partial<ApiPost> = {}): ApiPost {
  return {
    id: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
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
    audience: 'exam',
    exams: [EXAMS[0]!],
    postedAt: new Date().toISOString(),
    likeCount: 0,
    isLiked: false,
    likedBy: null,
    commentCount: 0,
    shareCount: 0,
    isSaved: false,
    isEdited: false,
    commentsOff: false,
    isSeen: true,
    status: 'live',
    moderation: null,
    previewComments: [],
    ...overrides,
  };
}

const photo = (name = 'notes.png') => new File(['png'], name, { type: 'image/png' });

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Composer with the API', () => {
  it('starts with no sample exams named', () => {
    expect(DEFAULT_POST_AUDIENCE).toEqual({ audience: 'exam', exams: [] });
  });

  it('uploads a photo as soon as it is added, with its real progress', async () => {
    let finish: (value: { id: string }) => void = () => undefined;
    let report: UploadOptions['onProgress'];
    api.upload.mockImplementation((_file: Blob, _name: string, options: UploadOptions) => {
      report = options.onProgress;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const { result } = renderHook(() => usePostDraft(EMPTY_POST_DRAFT));
    act(() => {
      result.current.addFiles([photo()]);
    });
    await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    expect(api.upload.mock.calls[0]![1]).toBe('notes.png');
    act(() => report?.(0.45));
    expect(result.current.draft.media[0]).toMatchObject({ status: 'uploading', progress: 45 });
    await act(async () => finish({ id: 'upload-1' }));
    expect(result.current.draft.media[0]).toMatchObject({
      status: 'ready',
      progress: 100,
      uploadId: 'upload-1',
    });
  });

  it('shows Finishing once every byte is sent, until the server answers', async () => {
    let finish: (value: { id: string }) => void = () => undefined;
    let sent: UploadOptions['onSent'];
    api.upload.mockImplementation((_file: Blob, _name: string, options: UploadOptions) => {
      sent = options.onSent;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const { result } = renderHook(() => usePostDraft(EMPTY_POST_DRAFT));
    act(() => {
      result.current.addFiles([photo()]);
    });
    await waitFor(() => expect(sent).toBeTypeOf('function'));
    act(() => sent?.());
    expect(result.current.draft.media[0]).toMatchObject({
      status: 'uploading',
      progress: 100,
      isFinishing: true,
    });
    await act(async () => finish({ id: 'upload-1' }));
    expect(result.current.draft.media[0]).toMatchObject({ status: 'ready', isFinishing: false });
  });

  it('marks a refused file too big, another failure failed, and Retry sends it again', async () => {
    api.upload.mockRejectedValueOnce(
      new ApiError({ status: 413, code: 'feed.file_too_large', message: 'Too large' }),
    );
    api.upload.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', message: 'x' }));
    api.upload.mockResolvedValueOnce({ id: 'upload-2' });
    const { result } = renderHook(() => usePostDraft(EMPTY_POST_DRAFT));
    act(() => {
      result.current.addFiles([photo('a.png'), photo('b.png')]);
    });
    await waitFor(() =>
      expect(result.current.draft.media.map((item) => item.status)).toEqual(['tooBig', 'failed']),
    );
    const failed = result.current.draft.media[1]!;
    act(() => result.current.dispatch({ type: 'retry', id: failed.id }));
    await waitFor(() => expect(result.current.draft.media[1]).toMatchObject({ status: 'ready' }));
    expect(api.upload).toHaveBeenCalledTimes(3);
  });

  it('stops an upload when its file is removed', async () => {
    let signal: AbortSignal | undefined;
    api.upload.mockImplementation((_file: Blob, _name: string, options: UploadOptions) => {
      signal = options.signal;
      return new Promise(() => undefined);
    });
    const { result } = renderHook(() => usePostDraft(EMPTY_POST_DRAFT));
    act(() => {
      result.current.addFiles([photo()]);
    });
    await waitFor(() => expect(signal).toBeDefined());
    act(() => result.current.remove(result.current.draft.media[0]!));
    expect(signal?.aborted).toBe(true);
  });

  it('locks only the size when editing', () => {
    const { result } = renderHook(() => usePostDraft(EMPTY_POST_DRAFT, false, true));
    expect(result.current.isSizeLocked).toBe(true);
  });

  it('shares the uploaded files with the chosen exams by id', async () => {
    api.createPost.mockResolvedValue(apiPost({ id: 'post-1' }));
    const draft = {
      ...EMPTY_POST_DRAFT,
      caption: '  My notes  ',
      aspect: '1:1' as const,
      audience: { audience: 'exam' as const, exams: ['Primary FRCA'] },
      media: [
        {
          id: 'local-1',
          kind: 'photo' as const,
          src: 'blob:test',
          alt: 'A diagram ',
          sizeBytes: 10,
          status: 'ready' as const,
          progress: 100,
          isObjectUrl: true,
          crop: { x: 50, y: 50, zoom: 1 },
          uploadId: 'upload-1',
        },
      ],
    };
    const post = await sharePost(draft, EXAMS);
    expect(api.createPost).toHaveBeenCalledWith({
      caption: 'My notes',
      audience: 'exam',
      examIds: ['gb-primary-frca'],
      aspect: '1:1',
      commentsOff: false,
      media: [{ uploadId: 'upload-1', alt: 'A diagram' }],
    });
    expect(post).toMatchObject({ id: 'post-1', authorId: 'me' });
  });

  it('saves an edit with only the descriptions that changed', async () => {
    api.updatePost.mockResolvedValue(apiPost({ isEdited: true }));
    const post = {
      id: 'post-1',
      authorId: 'me',
      caption: 'Old',
      media: [
        { id: 'm1', kind: 'photo' as const, src: 'x', alt: 'Same' },
        { id: 'm2', kind: 'photo' as const, src: 'y', alt: 'Old words' },
      ],
      aspect: '4:5' as const,
      audience: 'everyone' as const,
      ago: 'Just now',
      likeCount: 0,
      commentCount: 0,
      shareCount: 0,
      comments: [],
    };
    const base = {
      id: '',
      kind: 'photo' as const,
      src: 'x',
      sizeBytes: 0,
      status: 'ready' as const,
      progress: 100,
      isObjectUrl: false,
      crop: { x: 50, y: 50, zoom: 1 },
    };
    await saveEdit(
      post,
      {
        ...EMPTY_POST_DRAFT,
        caption: 'New',
        audience: { audience: 'partners', exams: [] },
        areCommentsOff: true,
        media: [
          { ...base, id: 'm1', alt: 'Same' },
          { ...base, id: 'm2', alt: 'New words' },
        ],
      },
      EXAMS,
    );
    expect(api.updatePost).toHaveBeenCalledWith('post-1', {
      caption: 'New',
      audience: 'partners',
      examIds: [],
      commentsOff: true,
      alts: [{ mediaId: 'm2', alt: 'New words' }],
    });
  });

  it('shares a reel between the trim handles in milliseconds', async () => {
    api.createReel.mockResolvedValue(apiPost({ kind: 'reel' }));
    await shareReel(
      {
        ...EMPTY_REEL_DRAFT,
        start: 2.5,
        end: 44.25,
        caption: 'Doppler',
        audience: { audience: 'exam', exams: [] },
      },
      'upload-9',
      EXAMS,
    );
    expect(api.createReel).toHaveBeenCalledWith({
      uploadId: 'upload-9',
      caption: 'Doppler',
      audience: 'exam',
      examIds: ['gb-final-frca'],
      commentsOff: false,
      startMs: 2500,
      endMs: 44250,
    });
  });
});

describe('Composer upload helpers', () => {
  it('maps exam names to ids, falling back to the first exam', () => {
    expect(examIdsFor(['Final FRCA', 'Unknown'], EXAMS)).toEqual(['gb-final-frca']);
    expect(examIdsFor([], EXAMS)).toEqual(['gb-final-frca']);
    expect(examIdsFor([], [])).toEqual([]);
  });

  it('turns a drawn still into a JPEG file', async () => {
    const blob = dataUrlToBlob('data:image/jpeg;base64,/9j/');
    expect(blob?.type).toBe('image/jpeg');
    expect(blob?.size).toBe(3);
    expect(dataUrlToBlob('not a data url')).toBeNull();
  });

  it('knows a too-large refusal from other failures', () => {
    expect(failedStatus(new ApiError({ status: 413, code: 'x', message: 'x' }))).toBe('tooBig');
    expect(failedStatus(new ApiError({ status: 500, code: 'x', message: 'x' }))).toBe('failed');
  });
});
