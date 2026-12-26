import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiComment, ApiPerson, ApiPost, FeedApi } from '@/features/feed/api';
import { COMMENT_HIGHLIGHT_MS } from '@/features/feed/components/comment-focus';
import { PostPage } from '@/features/feed/components/post/post-page';
import { ReelsPage } from '@/features/feed/components/reels/reels-page';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { messages } from '@/i18n/messages';
import { MY_POSTS, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';

// Reels load from the Feed API: this fake serves one reel and its comments.
const api = vi.hoisted(() => ({
  reels: vi.fn(),
  partnerReels: vi.fn(),
  comments: vi.fn(),
  seen: vi.fn(),
  post: vi.fn(),
}));
vi.mock('@/features/feed/api', async (importOriginal) => ({
  ...(await importOriginal<typeof FeedApiModule>()),
  isFeedLive: () => true,
  feedSource: () => 'http',
  getFeedApi: () => api as unknown as FeedApi,
}));

const MARCUS: ApiPerson = {
  id: 'person-marcus',
  fullName: 'Marcus Green',
  initials: 'MG',
  avatarUrl: null,
  profession: 'Medical doctor',
  exam: 'Final FRCA',
  relationship: 'partner',
};

const REEL: ApiPost = {
  id: 'reel-marcus',
  kind: 'reel',
  author: MARCUS,
  caption: 'Passed my viva',
  media: [],
  video: {
    url: 'https://files.example.test/reel-marcus.mp4',
    posterUrl: 'https://files.example.test/reel-marcus.jpg',
    contentType: 'video/mp4',
    startMs: 0,
    endMs: 9_000,
    durationSeconds: 10,
  },
  aspect: 'original',
  audience: 'partners',
  exams: [],
  postedAt: new Date().toISOString(),
  likeCount: 0,
  isLiked: false,
  likedBy: null,
  commentCount: 2,
  shareCount: 0,
  isSaved: false,
  isEdited: false,
  commentsOff: false,
  isSeen: false,
  status: 'live',
  moderation: null,
  previewComments: [],
};

const reelComment = (id: string, text: string): ApiComment => ({
  id,
  author: MARCUS,
  text,
  createdAt: new Date().toISOString(),
  likeCount: 0,
  isLiked: false,
  isMine: false,
  canDelete: false,
  replies: [],
});

const REEL_COMMENTS = [
  reelComment('c1', 'Congratulations, Marcus! Which practice tests did you use?'),
  reelComment('c3', 'Brilliant result. Thank you for sharing what worked.'),
];

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_FEED = useFeedStore.getState();
const scrolled: Element[] = [];

function renderWithIntl(node: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** The highlighted element around a comment's words, or null. */
const highlightOf = (text: string) => screen.getByText(text).closest('.bg-info-subtle');

beforeEach(() => {
  seedSampleFeed();
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedStore.setState({ myPosts: MY_POSTS });
  useFeedUi.setState({ overlay: null });
  Object.values(api).forEach((mock) => mock.mockReset());
  api.reels.mockResolvedValue({ items: [REEL], nextCursor: null });
  // Only the reel is served; posts keep the comments already in the Feed's cache.
  api.comments.mockImplementation((id: string) =>
    id === REEL.id
      ? Promise.resolve({ items: REEL_COMMENTS, nextCursor: null, total: 2 })
      : Promise.reject(new Error('offline')),
  );
  api.seen.mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.push(this);
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('a notification about a comment on a post', () => {
  it('scrolls to the comment and highlights it briefly', async () => {
    vi.useFakeTimers();
    renderWithIntl(<PostPage postId="post-marcus-aws" focusCommentId="c3" />);
    const words = 'Huge. How long did you prepare for?';
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]?.textContent).toContain(words);
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(highlightOf(words)).toBeTruthy();
    expect(highlightOf('Congratulations, Marcus. Well deserved.')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(COMMENT_HIGHLIGHT_MS);
    });
    expect(highlightOf(words)).toBeNull();
  });

  it('opens the thread of a reply and lets you fold it away again', async () => {
    renderWithIntl(<PostPage postId="post-chidi-ultrasound" focusCommentId="c1r1" />);
    const reply = 'Thank you, Sarah. Tell me how the mock goes.';
    expect(screen.getByText(reply)).toBeTruthy();
    expect(scrolled[0]?.textContent).toContain(reply);
    await waitFor(() => expect(highlightOf(reply)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Hide replies/ }));
    expect(screen.queryByText(reply)).toBeNull();
  });

  it('just opens the post when the comment is gone', () => {
    renderWithIntl(<PostPage postId="post-marcus-aws" focusCommentId="deleted" />);
    expect(screen.getByText('Congratulations, Marcus. Well deserved.')).toBeTruthy();
    expect(scrolled).toHaveLength(0);
    expect(document.querySelector('.bg-info-subtle')).toBeNull();
  });
});

describe('a notification about a comment on a reel', () => {
  it('opens that reel’s comments at the comment', async () => {
    renderWithIntl(<ReelsPage tab="forYou" startReelId="reel-marcus" focusCommentId="c3" />);
    const words = 'Brilliant result. Thank you for sharing what worked.';
    expect(await screen.findByText(words)).toBeTruthy();
    expect(scrolled.some((node) => node.textContent?.includes(words))).toBe(true);
    await waitFor(() => expect(highlightOf(words)).toBeTruthy());
  });

  it('opens the reel’s comments without error when the comment is gone', async () => {
    renderWithIntl(
      <ReelsPage
        tab="forYou"

        startReelId="reel-marcus"
        focusCommentId="deleted"
      />,
    );
    expect(
      await screen.findByText('Congratulations, Marcus! Which practice tests did you use?'),
    ).toBeTruthy();
    expect(scrolled).toHaveLength(0);
  });

  it('keeps comments closed without a comment in the link', async () => {
    renderWithIntl(<ReelsPage tab="forYou" startReelId="reel-marcus" />);
    await waitFor(() => expect(api.reels).toHaveBeenCalled());
    expect(api.comments).not.toHaveBeenCalled();
    expect(screen.queryByText('Brilliant result. Thank you for sharing what worked.')).toBeNull();
  });
});
