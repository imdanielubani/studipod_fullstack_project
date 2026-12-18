import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ToastModule from '@/components/ui/toast';
import type * as FeedApiModule from '@/features/feed/api';
import type * as ComposerExamsModule from '@/features/feed/components/composer/composer-exams';
import type { ApiPost, FeedApi } from '@/features/feed/api';
import type { FeedPost } from '@/features/feed/lib/types';
import { messages } from '@/i18n/messages';

// Posts with words and no photos or videos: writing, editing and showing them.
const api = { upload: vi.fn(), createPost: vi.fn(), updatePost: vi.fn() };
const feed = { isLive: false };

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => feed.isLive,
    feedSource: () => (feed.isLive ? 'http' : 'mock'),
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
  return { ...actual, notify: { ...actual.notify, error: vi.fn(), success: vi.fn() } };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const { PostComposer } = await import('@/features/feed/components/composer/post-composer');
const { FeedOverlayHost } = await import('@/features/feed/components/feed-overlay-host');
const { PostCard } = await import('@/features/feed/components/post/post-card');
const { PostGrid, postItems } = await import('@/features/feed/components/profile/profile-grid');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');
const { useFeedUi } = await import('@/features/feed/lib/feed-ui-store');
const { FEED_POSTS, findPost } = await import('@/features/feed/lib/sample-feed');

const INITIAL_FEED = useFeedStore.getState();
const TEXT_POST_ID = 'post-oliver-viva';
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

const PHOTO_POST: FeedPost = {
  id: 'post-1',
  authorId: 'me',
  caption: 'Notes',
  media: [{ id: 'm1', kind: 'photo', src: '/one.webp', alt: 'One' }],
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
    isEdited: false,
    commentsOff: false,
    isSeen: true,
    status: 'live',
    moderation: null,
    previewComments: [],
    ...overrides,
  };
}

function withProviders(children: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

function renderComposer(editPostId?: string) {
  return render(
    withProviders(
      <PostComposer
        open
        editPostId={editPostId}
        onClose={() => undefined}
        onClosed={() => undefined}
      />,
    ),
  );
}

const textPost = () => findPost(TEXT_POST_ID)!;

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  feed.isLive = false;
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  globalThis.__mediaMatches = undefined;
});

describe('Writing a text post', () => {
  it('keeps Share off with no words and no files, even with only spaces', () => {
    renderComposer();
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    const share = within(dialog).getByRole('button', { name: 'Share post' }) as HTMLButtonElement;
    expect(share.disabled).toBe(true);
    expect(
      within(dialog).getAllByText('Write something or add a photo or video to share.').length,
    ).toBeGreaterThan(0);
    fireEvent.change(within(dialog).getByLabelText('Caption'), { target: { value: '   ' } });
    expect(share.disabled).toBe(true);
    expect(within(dialog).getByText('Optional, up to 10')).toBeTruthy();
  });

  it('shares words with no photos or videos, sending an empty media list', async () => {
    feed.isLive = true;
    api.createPost.mockResolvedValue(apiPost({ caption: 'Anyone up for a mock viva?' }));
    renderComposer();
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    fireEvent.change(within(dialog).getByLabelText('Caption'), {
      target: { value: '  Anyone up for a mock viva?  ' },
    });
    const share = within(dialog).getByRole('button', { name: 'Share post' }) as HTMLButtonElement;
    expect(share.disabled).toBe(false);
    // No crop and size step without a photo.
    expect(screen.queryByRole('dialog', { name: 'Crop and size' })).toBeNull();
    fireEvent.click(share);

    await waitFor(() => expect(api.createPost).toHaveBeenCalledTimes(1));
    expect(api.createPost.mock.calls[0]![0]).toMatchObject({
      caption: 'Anyone up for a mock viva?',
      aspect: '4:5',
      media: [],
    });
    expect(api.upload).not.toHaveBeenCalled();
    await waitFor(() => expect(useFeedStore.getState().myPosts[0]?.media).toEqual([]));
  });

  it('adds a text post to the Feed on the sample', () => {
    vi.useFakeTimers();
    try {
      renderComposer();
      const dialog = screen.getByRole('dialog', { name: 'New post' });
      fireEvent.change(within(dialog).getByLabelText('Caption'), {
        target: { value: 'Quiz me on Doppler' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Share post' }));
      act(() => vi.runAllTimers());
      expect(useFeedStore.getState().myPosts[0]).toMatchObject({
        caption: 'Quiz me on Doppler',
        media: [],
        aspect: '4:5',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Editing a post down to its words', () => {
  it('removes every file and saves with an empty media list', async () => {
    feed.isLive = true;
    useFeedStore.setState({ myPosts: [PHOTO_POST] });
    api.updatePost.mockResolvedValue(apiPost());
    renderComposer('post-1');

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    fireEvent.click(save);

    await waitFor(() => expect(api.updatePost).toHaveBeenCalledTimes(1));
    expect(api.updatePost).toHaveBeenCalledWith(
      'post-1',
      expect.objectContaining({ caption: 'Notes', media: [] }),
    );
  });

  it('keeps Save off with no words and no files, and says why', () => {
    feed.isLive = true;
    useFeedStore.setState({ myPosts: [PHOTO_POST] });
    renderComposer('post-1');

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: '' } });
    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const why = 'Write a caption or keep a photo or video to save your post.';
    // The footer on wider screens, the note above the toolbar on phones.
    expect(screen.getAllByText(why).length).toBe(2);
    expect(save.getAttribute('aria-describedby')).toBeTruthy();
    fireEvent.click(save);
    expect(api.updatePost).not.toHaveBeenCalled();
  });
});

describe('Showing a text post', () => {
  it('is in the sample Feed', () => {
    expect(FEED_POSTS.some((post) => post.id === TEXT_POST_ID && post.media.length === 0)).toBe(
      true,
    );
  });

  it('shows its words on the card with no empty photo box', () => {
    const { container } = render(withProviders(<PostCard post={textPost()} />));
    expect(screen.getByText(/The tip that finally fixed my viva nerves/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open the post' })).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[class*="aspect-"]')).toBeNull();
  });

  it('keeps See more for a long text post', () => {
    const long = { ...textPost(), caption: `${'Revise the oxygen cascade daily. '.repeat(14)}` };
    render(withProviders(<PostCard post={long} />));
    const more = screen.getByRole('button', { name: 'See more' });
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'See less' })).toBeTruthy();
  });

  it('shows a brand-tinted text tile in a profile grid', () => {
    const post = textPost();
    render(withProviders(<PostGrid items={postItems([post])} label="Posts" />));
    const tile = screen.getByRole('button', { name: /^Open post: The tip that finally/ });
    expect(tile.className).toContain('bg-brand-soft');
    expect(tile.querySelector('img')).toBeNull();
    expect(tile.textContent).toContain('The tip that finally fixed my viva nerves');
  });

  it('shows its words on a plain panel in the viewer on desktop, once', () => {
    render(withProviders(<FeedOverlayHost />));
    act(() => useFeedUi.getState().open({ kind: 'viewer', postId: TEXT_POST_ID }));
    const panel = screen.getByRole('region', { name: 'Post text' });
    expect(panel.textContent).toContain('The tip that finally fixed my viva nerves');
    expect(panel.className).toContain('bg-brand-soft');
    expect(screen.getAllByText(/The tip that finally fixed my viva nerves/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Open the post' })).toBeNull();
  });

  it('shows its words on a plain panel in the viewer on phones', () => {
    globalThis.__mediaMatches = false;
    render(withProviders(<FeedOverlayHost />));
    act(() => useFeedUi.getState().open({ kind: 'viewer', postId: TEXT_POST_ID }));
    const panel = screen.getByRole('region', { name: 'Post text' });
    expect(panel.textContent).toContain('The tip that finally fixed my viva nerves');
  });
});
