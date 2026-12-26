import { render, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ToastModule from '@/components/ui/toast';
import type * as FeedApiModule from '@/features/feed/api';
import type { ApiComment, FeedApi } from '@/features/feed/api';
import { ApiError } from '@/lib/api/api-error';
import { messages } from '@/i18n/messages';

// Feed posts, comments, reports and shares with the API: every Feed call goes to this fake.
const api = {
  addComment: vi.fn(),
  report: vi.fn(),
  share: vi.fn(),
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

vi.mock('@/components/ui/toast', async (importOriginal) => {
  const actual = await importOriginal<typeof ToastModule>();
  return { ...actual, notify: { ...actual.notify, error: toastError } };
});

const { apiReason, sendReport } = await import('@/features/feed/components/safety/report-overlay');
const { pendingCount, sendComment, withSavedComment, useSavedComments } =
  await import('@/features/feed/components/post/live-comments');
const { countShare } = await import('@/features/feed/components/post/share-overlay');
const { PostMedia, isRemoteMedia } = await import('@/features/feed/components/post/post-media');
const { useFeedCache } = await import('@/features/feed/lib/feed-cache');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');
const { FEED_POSTS, ME_ID } = await import('../../../support/fixtures/feed/sample-feed');

const POST = FEED_POSTS[0]!;
const INITIAL_FEED = useFeedStore.getState();

function apiComment(overrides: Partial<ApiComment> = {}): ApiComment {
  return {
    id: 'comment-server-1',
    author: {
      id: 'me-real-id',
      fullName: 'Amara Nwosu',
      initials: 'AN',
      avatarUrl: null,
      profession: 'Medical doctor',
      exam: 'Final FRCA',
      relationship: 'you',
    },
    text: 'Great notes',
    createdAt: new Date().toISOString(),
    likeCount: 0,
    isLiked: false,
    isMine: true,
    canDelete: true,
    replies: [],
    ...overrides,
  };
}

const pending = { id: 'tmp-1', authorId: ME_ID, text: 'Great notes', ago: 'now', likeCount: 0 };

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedCache.getState().clear();
  useSavedComments.setState({ ids: {} });
  useFeedCache.getState().remember({ posts: [{ ...POST, commentCount: 4, shareCount: 1 }] });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('reports with the API', () => {
  it('maps the form reasons to the reasons the server takes', () => {
    expect(apiReason({ type: 'post', id: 'p' }, 'falseInfo')).toBe('falseInfo');
    expect(apiReason({ type: 'comment', id: 'c', parentId: 'p' }, 'sharingPatient')).toBe(
      'patient',
    );
    expect(apiReason({ type: 'comment', id: 'c', parentId: 'p' }, 'sharingLiveExam')).toBe(
      'liveExam',
    );
    expect(apiReason({ type: 'comment', id: 'c', parentId: 'p' }, 'falseInfo')).toBe('other');
    expect(apiReason({ type: 'profile', id: 'u' }, 'impersonation')).toBe('other');
  });

  it('sends a post report with its note and a comment report without one', () => {
    api.report.mockResolvedValue(undefined);
    sendReport({ type: 'post', id: 'post-1' }, 'spam', '  It is an advert ');
    sendReport({ type: 'reel', id: 'reel-1' }, 'patient', '');
    sendReport({ type: 'comment', id: 'comment-1', parentId: 'post-1' }, 'sharingPatient', 'x');
    expect(api.report).toHaveBeenNthCalledWith(1, {
      type: 'post',
      id: 'post-1',
      reason: 'spam',
      note: 'It is an advert',
    });
    expect(api.report).toHaveBeenNthCalledWith(2, {
      type: 'post',
      id: 'reel-1',
      reason: 'patient',
    });
    expect(api.report).toHaveBeenNthCalledWith(3, {
      type: 'comment',
      id: 'comment-1',
      reason: 'patient',
    });
  });
});

describe('comments with the API', () => {
  it('puts a saved reply under the comment it answers', () => {
    const list = [
      { ...pending, id: 'c1' },
      { ...pending, id: 'c2' },
    ];
    const saved = { ...pending, id: 'r1' };
    expect(withSavedComment(list, saved, null).map((entry) => entry.id)).toEqual([
      'c1',
      'c2',
      'r1',
    ]);
    expect(withSavedComment(list, saved, 'c2')[1]?.replies?.map((entry) => entry.id)).toEqual([
      'r1',
    ]);
  });

  it('counts only comments still on their way', () => {
    const added = {
      'post-1': [
        { ...pending, id: 'a' },
        { ...pending, id: 'b' },
      ],
      'post-1#replies#c1': [{ ...pending, id: 'c' }],
      'post-2': [{ ...pending, id: 'd' }],
    };
    expect(pendingCount(added, 'post-1', { a: true }, {})).toBe(2);
    expect(pendingCount(added, 'post-1', { a: true }, { c: true })).toBe(1);
  });

  it('keeps a saved comment with its real id and counts it once', async () => {
    api.addComment.mockResolvedValue(apiComment());
    useFeedStore.getState().addComment(POST.id, pending);
    sendComment(POST.id, POST.id, pending, null);

    await waitFor(() =>
      expect(useFeedStore.getState().addedComments[POST.id]?.[0]?.id).toBe('comment-server-1'),
    );
    expect(api.addComment).toHaveBeenCalledWith(POST.id, 'Great notes', undefined);
    expect(useFeedCache.getState().posts[POST.id]?.commentCount).toBe(5);
    expect(useSavedComments.getState().ids['comment-server-1']).toBe(true);
    const state = useFeedStore.getState();
    expect(pendingCount(state.addedComments, POST.id, useSavedComments.getState().ids, {})).toBe(0);
  });

  it('sends a reply with the comment it answers', async () => {
    api.addComment.mockResolvedValue(apiComment({ id: 'reply-1' }));
    sendComment(POST.id, `${POST.id}#replies#c1`, pending, 'c1');
    await waitFor(() => expect(api.addComment).toHaveBeenCalledWith(POST.id, 'Great notes', 'c1'));
  });

  it('takes a refused comment away and says why', async () => {
    api.addComment.mockRejectedValue(
      new ApiError({ status: 403, code: 'COMMENTS_OFF', message: 'Comments are turned off.' }),
    );
    useFeedStore.getState().addComment(POST.id, pending);
    sendComment(POST.id, POST.id, pending, null);

    await waitFor(() => expect(useFeedStore.getState().addedComments[POST.id]).toEqual([]));
    expect(toastError).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Comments are turned off.' }),
    );
    expect(useFeedCache.getState().posts[POST.id]?.commentCount).toBe(4);
  });
});

describe('shares with the API', () => {
  it('counts a shared post with the number the server gives back', async () => {
    api.share.mockResolvedValue({ shareCount: 7 });
    countShare({ type: 'post', id: POST.id });
    await waitFor(() => expect(useFeedCache.getState().posts[POST.id]?.shareCount).toBe(7));
    expect(api.share).toHaveBeenCalledWith(POST.id);
  });

  it('does not count a shared profile', () => {
    countShare({ type: 'profile', id: 'person-1' });
    expect(api.share).not.toHaveBeenCalled();
  });
});

describe('media with the API', () => {
  it('loads signed links as they are and plays a real, muted video', () => {
    expect(isRemoteMedia('https://files.example.com/a.jpg?sig=1')).toBe(true);
    expect(isRemoteMedia('/sample/photo.jpg')).toBe(false);
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);

    const { container } = render(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <PostMedia
          aspect="4:5"
          media={[
            {
              id: 'v1',
              kind: 'video',
              src: 'https://files.example.com/v.mp4?sig=1',
              poster: 'https://files.example.com/v.jpg?sig=1',
              alt: 'A short reel',
              duration: '0:12',
            },
          ]}
        />
      </NextIntlClientProvider>,
    );

    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.muted).toBe(true);
    expect(video?.getAttribute('playsinline')).not.toBeNull();
    expect(video?.getAttribute('preload')).toBe('metadata');
    expect(video?.getAttribute('poster')).toBe('https://files.example.com/v.jpg?sig=1');
    pause.mockRestore();
  });
});
