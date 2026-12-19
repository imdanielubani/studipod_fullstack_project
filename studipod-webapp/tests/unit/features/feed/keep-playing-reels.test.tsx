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

const videoOf = (id: string) =>
  document.querySelector<HTMLVideoElement>(`video[src="https://files.example.test/${id}.mp4"]`);

/** Every video `pause()` was called on. */
const paused = new Set<HTMLMediaElement>();

/** A stand-in for window.visualViewport, so a test can open the on-screen keyboard. */
class FakeViewport extends EventTarget {
  height = window.innerHeight;
  width = window.innerWidth;
  offsetTop = 0;
  offsetLeft = 0;
  scale = 1;
  /** The keyboard covers `px` of the bottom of the screen (0 closes it). */
  keyboard(px: number) {
    this.height = window.innerHeight - px;
    this.dispatchEvent(new Event('resize'));
  }
}

let viewport: FakeViewport;

beforeEach(() => {
  paused.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    paused.add(this);
  });
  Object.values(api).forEach((mock) => mock.mockReset());
  api.seen.mockResolvedValue(undefined);
  api.comments.mockResolvedValue({ items: [COMMENT], nextCursor: null, total: 1 });
  viewport = new FakeViewport();
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  // Phones: the comments open as a sheet with the reel shrunk above it.
  globalThis.__mediaMatches = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, 'visualViewport');
});

async function openReelsAt(id: string) {
  api.reels.mockResolvedValue({
    items: [apiReel('reel-1'), apiReel('reel-2'), apiReel('reel-3')],
    nextCursor: null,
  });
  renderLive(<ReelsPage tab="forYou" preview="default" startReelId={id} />);
  await waitFor(() => expect(videoOf(id)).not.toBeNull());
  return videoOf(id)!;
}

const activeSlide = () => screen.getByRole('region', { name: /^Reel \d of 3/ });

describe('Reels keep playing through comments and the keyboard', () => {
  it('keeps the same video playing, shrunk above the comments sheet, and back again', async () => {
    const video = await openReelsAt('reel-2');
    paused.clear();

    fireEvent.click(
      within(activeSlide()).getAllByRole('button', { name: /^Comments, 1 comment/ })[0]!,
    );
    await screen.findByText('Great summary of the brachial plexus');

    // The reel above the sheet is the playing video itself, not a still of it.
    const back = screen.getByRole('button', { name: 'Back to the reel' });
    expect(back.parentElement!.querySelector('video')).toBe(video);
    expect(video.isConnected).toBe(true);
    expect(paused.has(video)).toBe(false);
    expect(screen.getByRole('region', { name: /^Reel 2 of 3/ })).toBeTruthy();

    // Typing a comment, with the keyboard open, changes nothing for the reel.
    const field = within(screen.getByRole('region', { name: 'Comments' })).getByLabelText(
      'Add a comment for Ngozi Adeyemi',
    );
    fireEvent.focus(field);
    act(() => viewport.keyboard(320));
    fireEvent.change(field, { target: { value: 'Thank you' } });
    expect(paused.has(video)).toBe(false);
    expect(videoOf('reel-2')).toBe(video);
    // The sheet floats on top of the keyboard instead of resizing the reel.
    expect(screen.getByRole('region', { name: 'Comments' }).style.position).toBe('fixed');

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the reel' }));
    act(() => vi.advanceTimersByTime(200));
    vi.useRealTimers();
    expect(screen.queryByRole('region', { name: 'Comments' })).toBeNull();
    expect(videoOf('reel-2')).toBe(video);
    expect(paused.has(video)).toBe(false);
    expect(screen.getByRole('button', { name: 'Pause reel' })).toBeTruthy();
  });

  it('rides the field under the reel on the keyboard without moving the reel', async () => {
    const video = await openReelsAt('reel-2');
    const bar = screen.getByTestId('reel-comment-bar');
    paused.clear();

    act(() => viewport.keyboard(320));
    expect(bar.style.transform).toBe('translateY(-320px)');
    expect(paused.has(video)).toBe(false);

    act(() => viewport.keyboard(0));
    expect(bar.style.transform).toBe('');
  });

  it('stays on the same reel when the list changes height (a resizing keyboard)', async () => {
    const video = await openReelsAt('reel-2');
    const scroller = activeSlide().parentElement!;
    let height = 800;
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => height });
    scroller.scrollTop = 800;
    fireEvent.scroll(scroller);
    paused.clear();

    // The page shrinks for the keyboard and the browser scrolls the list to fit: 800 / 500
    // rounds to the third reel, but the reel on screen must stay the second.
    height = 500;
    fireEvent.scroll(scroller);
    expect(screen.getByRole('region', { name: /^Reel 2 of 3/ })).toBeTruthy();
    expect(paused.has(video)).toBe(false);
    expect(scroller.scrollTop).toBe(500);

    // A real swipe still moves on.
    scroller.scrollTop = 1000;
    fireEvent.scroll(scroller);
    expect(screen.getByRole('region', { name: /^Reel 3 of 3/ })).toBeTruthy();
  });

  it('still pauses when the reel is tapped', async () => {
    const video = await openReelsAt('reel-2');
    paused.clear();
    fireEvent.click(screen.getByRole('button', { name: 'Pause reel' }));
    expect(paused.has(video)).toBe(true);
  });
});

describe('Partner reels keep playing while you reply', () => {
  it('plays on (looping) while the reply field is in use, then moves on again', async () => {
    api.partnerReels.mockResolvedValue({
      mine: [],
      groups: [{ person: PARTNER, reels: [apiReel('reel-1'), apiReel('reel-2')], hasUnseen: true }],
    });
    renderLive(<PartnerReelsViewer personId="person-ngozi" />);
    await waitFor(() => expect(videoOf('reel-1')).not.toBeNull());
    const video = videoOf('reel-1')!;
    paused.clear();

    const field = screen.getByLabelText('Reply to Ngozi Adeyemi');
    fireEvent.focus(field);
    act(() => viewport.keyboard(320));
    expect(paused.has(video)).toBe(false);

    // Reaching its end while you type: it starts again instead of moving on.
    act(() => void fireEvent.ended(video));
    expect(videoOf('reel-1')).toBe(video);

    fireEvent.blur(field);
    act(() => void fireEvent.ended(video));
    await waitFor(() => expect(videoOf('reel-2')).not.toBeNull());
  });
});
