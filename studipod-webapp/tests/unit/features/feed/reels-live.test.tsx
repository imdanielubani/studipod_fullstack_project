import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiComment, ApiPerson, ApiPost, FeedApi } from '@/features/feed/api';
import { messages } from '@/i18n/messages';

// Reels with the API: every Feed call goes to this fake.
const api = {
  partnerReels: vi.fn(),
  reels: vi.fn(),
  comments: vi.fn(),
  addComment: vi.fn(),
  seen: vi.fn(),
  post: vi.fn(),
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

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/reels',
}));

const { PartnerReelsViewer } =
  await import('@/features/feed/components/reels/partner-reels-viewer');
const { ReelsPage } = await import('@/features/feed/components/reels/reels-page');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');

const PARTNER: ApiPerson = {
  id: 'person-ngozi',
  fullName: 'Ngozi Adeyemi',
  initials: 'NA',
  avatarUrl: null,
  profession: 'Medical doctor',
  exam: 'Final FRCA',
  relationship: 'partner',
};

function apiReel(id: string, overrides: Partial<ApiPost> = {}): ApiPost {
  return {
    id,
    kind: 'reel',
    author: PARTNER,
    caption: `Reel ${id}`,
    media: [],
    video: {
      url: `https://files.example.test/${id}.mp4`,
      posterUrl: `https://files.example.test/${id}.jpg`,
      contentType: 'video/mp4',
      startMs: 1_000,
      endMs: 9_000,
      durationSeconds: 10,
    },
    aspect: 'original',
    audience: 'partners',
    exams: [],
    postedAt: new Date().toISOString(),
    likeCount: 3,
    isLiked: true,
    likedBy: null,
    commentCount: 1,
    shareCount: 0,
    isSaved: false,
    isEdited: false,
    commentsOff: false,
    isSeen: false,
    status: 'live',
    moderation: null,
    previewComments: [],
    ...overrides,
  };
}

const COMMENT: ApiComment = {
  id: 'comment-1',
  author: PARTNER,
  text: 'Great summary of the brachial plexus',
  createdAt: new Date().toISOString(),
  likeCount: 0,
  isLiked: false,
  isMine: false,
  canDelete: false,
  replies: [],
};

function renderLive(node: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const videos = () => [...document.querySelectorAll('video')];

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  Object.values(api).forEach((mock) => mock.mockReset());
  api.seen.mockResolvedValue(undefined);
  push.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Partner reels with the API', () => {
  it('plays the real video, marks it seen once it plays, and moves on when it ends', async () => {
    api.partnerReels.mockResolvedValue({
      mine: [],
      groups: [{ person: PARTNER, reels: [apiReel('reel-1'), apiReel('reel-2')], hasUnseen: true }],
    });
    renderLive(<PartnerReelsViewer personId="person-ngozi" />);
    expect(screen.getByRole('status')).toBeTruthy();

    await waitFor(() => expect(videos()).toHaveLength(1));
    const first = videos()[0]!;
    expect(first.getAttribute('src')).toBe('https://files.example.test/reel-1.mp4');
    expect(first.getAttribute('poster')).toBe('https://files.example.test/reel-1.jpg');
    expect(first.muted).toBe(true);
    expect(useFeedStore.getState().seenReels['reel-1']).toBeUndefined();

    act(() => void fireEvent.playing(first));
    expect(useFeedStore.getState().seenReels['reel-1']).toBe(true);
    expect(api.seen).toHaveBeenCalledWith('reel-1');

    act(() => void fireEvent.ended(first));
    await waitFor(() =>
      expect(videos()[0]?.getAttribute('src')).toBe('https://files.example.test/reel-2.mp4'),
    );
  });

  it('shows the still when the video will not load', async () => {
    api.partnerReels.mockResolvedValue({
      mine: [],
      groups: [{ person: PARTNER, reels: [apiReel('reel-1')], hasUnseen: true }],
    });
    renderLive(<PartnerReelsViewer personId="person-ngozi" />);
    await waitFor(() => expect(videos()).toHaveLength(1));
    act(() => void fireEvent.error(videos()[0]!));
    expect(videos()).toHaveLength(0);
    expect(
      document.querySelector('img[src="https://files.example.test/reel-1.jpg"]'),
    ).not.toBeNull();
  });

  it('offers Try again when the reels fail to load', async () => {
    api.partnerReels.mockRejectedValueOnce(new Error('offline'));
    renderLive(<PartnerReelsViewer personId="person-ngozi" />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    api.partnerReels.mockResolvedValue({
      mine: [],
      groups: [{ person: PARTNER, reels: [apiReel('reel-1')], hasUnseen: true }],
    });
    fireEvent.click(retry);
    await waitFor(() => expect(videos()).toHaveLength(1));
  });
});

describe('Reels with the API', () => {
  it('plays the first reel, shows your like from the API and loads its comments', async () => {
    api.reels.mockResolvedValue({ items: [apiReel('reel-1')], nextCursor: null });
    api.comments.mockResolvedValue({ items: [COMMENT], nextCursor: null, total: 1 });
    const mine: ApiComment = {
      ...COMMENT,
      id: 'comment-2',
      text: 'Thank you',
      author: { ...PARTNER, id: 'person-me', fullName: 'Daniel Ubani', relationship: 'you' },
      isMine: true,
      canDelete: true,
    };
    api.addComment.mockImplementation(() => {
      // After posting, the server's list has both.
      api.comments.mockResolvedValue({ items: [COMMENT, mine], nextCursor: null, total: 2 });
      return Promise.resolve(mine);
    });
    renderLive(<ReelsPage tab="forYou" preview="default" />);

    await waitFor(() => expect(videos()).toHaveLength(1));
    expect(api.reels).toHaveBeenCalledWith('forYou', undefined);
    expect(screen.getAllByRole('button', { name: 'Unlike, 3 likes' }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: /^Comments, 1 comment/ })[0]!);
    expect(await screen.findByText('Great summary of the brachial plexus')).toBeTruthy();
    expect(api.comments).toHaveBeenCalledWith('reel-1', undefined);

    const panel = screen.getByRole('region', { name: 'Comments' });
    const input = within(panel).getByLabelText('Add a comment for Ngozi Adeyemi');
    fireEvent.change(input, { target: { value: 'Thank you' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() =>
      expect(api.addComment).toHaveBeenCalledWith('reel-1', 'Thank you', undefined),
    );
    expect(await within(panel).findByText('Thank you')).toBeTruthy();
    expect(within(panel).getByText('2')).toBeTruthy();
  });

  it('shows the empty state when there are no reels, and Try again on an error', async () => {
    api.reels.mockResolvedValueOnce({ items: [], nextCursor: null });
    const { unmount } = renderLive(<ReelsPage tab="forYou" preview="default" />);
    expect(await screen.findByText('No reels yet')).toBeTruthy();
    unmount();

    api.reels.mockRejectedValueOnce(new Error('offline'));
    renderLive(<ReelsPage tab="partners" preview="default" />);
    expect(await screen.findByText('We couldn’t load reels')).toBeTruthy();
    api.reels.mockResolvedValue({ items: [apiReel('reel-1')], nextCursor: null });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(videos()).toHaveLength(1));
  });
});
