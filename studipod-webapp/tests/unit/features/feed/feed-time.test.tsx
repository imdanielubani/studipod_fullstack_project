import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FeedMedia, FeedPost } from '@/features/feed/lib/types';
import { messages } from '@/i18n/messages';

// The times on reels in the Feed: when it was posted, how long it plays, and how long it
// stays in the Feed.

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const { agoText } = await import('@/features/feed/api/adapt');
const { timeLeft } = await import('@/features/feed/lib/expiry');
const { noteServerTime, resetServerClock, serverNow } =
  await import('@/features/feed/lib/feed-clock');
const { PostHeader } = await import('@/features/feed/components/post/post-card');
const { PostMedia } = await import('@/features/feed/components/post/post-media');

const NOW = Date.parse('2026-12-18T12:00:00.000Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const wrap = (ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
      {ui}
    </NextIntlClientProvider>,
  );

function post(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'reel-1',
    authorId: 'me',
    caption: '',
    media: [],
    aspect: '4:5',
    audience: 'everyone',
    ago: 'Just now',
    postedAt: new Date(NOW).toISOString(),
    likeCount: 0,
    commentCount: 0,
    shareCount: 0,
    comments: [],
    ...overrides,
  };
}

const REEL: Extract<FeedMedia, { kind: 'video' }> = {
  id: 'v1',
  kind: 'video',
  poster: '',
  src: 'https://files.test/reel.mp4',
  alt: 'A reel',
  duration: '0:15',
  isReel: true,
  startMs: 5_000,
  endMs: 20_000,
};

/** jsdom videos do nothing: give one a length and a place, then tell it they changed. */
function playTo(video: HTMLVideoElement, seconds: number, length = 60) {
  Object.defineProperty(video, 'duration', { value: length, configurable: true });
  video.currentTime = seconds;
  fireEvent(video, new Event('loadedmetadata'));
  fireEvent(video, new Event('timeupdate'));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(NOW);
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  resetServerClock();
});

describe('when it was posted', () => {
  it('moves on from "Just now" while the Feed stays open', () => {
    wrap(<PostHeader post={post()} />);
    expect(screen.getAllByText(/Just now/).length).toBeGreaterThan(0);

    act(() => vi.advanceTimersByTime(2 * MINUTE + 1_000));
    expect(screen.queryAllByText(/Just now/)).toHaveLength(0);
    expect(screen.getAllByText(/2 mins ago/).length).toBeGreaterThan(0);
  });

  it('follows the server’s clock when this device’s clock is wrong', () => {
    // The device runs 5 minutes behind: the server says the reel went live "now".
    const serverTime = new Date(NOW + 5 * MINUTE).toISOString();
    noteServerTime(serverTime, NOW);
    expect(serverNow(NOW)).toBe(NOW + 5 * MINUTE);
    expect(agoText(serverTime, serverNow(NOW + 3 * MINUTE))).toBe('3 mins ago');
  });

  it('ignores a time it can’t read, or one far too far away to be the same moment', () => {
    noteServerTime('not a date', NOW);
    expect(serverNow(NOW)).toBe(NOW);
    noteServerTime('2026-12-01T12:00:00.000Z', NOW);
    expect(serverNow(NOW)).toBe(NOW);
  });
});

describe('time left before it leaves the Feed', () => {
  const at = (msAgo: number) => ({ ago: '', postedAt: new Date(NOW - msAgo).toISOString() });

  it('counts down the 24 hours in hours, then minutes', () => {
    expect(timeLeft(at(0), NOW)).toEqual({ unit: 'hours', count: 24 });
    expect(timeLeft(at(2 * HOUR + MINUTE), NOW)).toEqual({ unit: 'hours', count: 21 });
    expect(timeLeft(at(23 * HOUR + 15 * MINUTE), NOW)).toEqual({ unit: 'minutes', count: 45 });
    expect(timeLeft(at(24 * HOUR - 10_000), NOW)).toEqual({ unit: 'minutes', count: 1 });
    expect(timeLeft(at(24 * HOUR), NOW)).toBeNull();
  });

  it('never says more than 24 hours, even posted "in the future"', () => {
    expect(timeLeft(at(-10 * MINUTE), NOW)).toEqual({ unit: 'hours', count: 24 });
  });

  it('needs the exact time it was posted', () => {
    expect(timeLeft({ ago: '2 hours ago' }, NOW)).toBeNull();
  });

  it('shows on a reel in the Feed and counts down', () => {
    wrap(
      <PostMedia
        media={[REEL]}
        aspect="4:5"
        leavesFeed={{ ago: '', postedAt: new Date(NOW - 2 * HOUR).toISOString() }}
      />,
    );
    expect(screen.getByText('22h left')).toBeTruthy();
    expect(screen.getByText('Leaves the Feed in 22 hours')).toBeTruthy();

    act(() => vi.advanceTimersByTime(21 * HOUR + 30 * MINUTE));
    expect(screen.getByText('30m left')).toBeTruthy();
  });

  it('isn’t shown where the post stays (no lifetime given)', () => {
    wrap(<PostMedia media={[REEL]} aspect="4:5" />);
    expect(screen.queryByText(/left$/)).toBeNull();
  });
});

describe('the video’s play time', () => {
  const label = () => screen.getByTestId('video-time').textContent;

  it('shows the reel’s length, then the time left in it as it plays', () => {
    const { container } = wrap(<PostMedia media={[REEL]} aspect="4:5" />);
    expect(label()).toBe('0:15');
    const video = container.querySelector('video')!;

    act(() => playTo(video, 8));
    expect(label()).toBe('0:12');
    act(() => playTo(video, 14.2));
    expect(label()).toBe('0:06');
  });

  it('plays only the trimmed part of a reel', () => {
    const { container } = wrap(<PostMedia media={[REEL]} aspect="4:5" />);
    const video = container.querySelector('video')!;

    act(() => playTo(video, 0));
    expect(video.currentTime).toBe(5);
    act(() => playTo(video, 20.5));
    expect(video.currentTime).toBe(5);
    expect(label()).toBe('0:15');
  });

  it('reads the length from the file when the server had none', () => {
    const video: FeedMedia = { ...REEL, isReel: false, duration: '0:00' };
    delete (video as { startMs?: number }).startMs;
    delete (video as { endMs?: number }).endMs;
    const { container } = wrap(<PostMedia media={[video]} aspect="4:5" />);
    expect(label()).toBe('0:00');

    act(() => playTo(container.querySelector('video')!, 0, 42));
    expect(label()).toBe('0:42');
  });
});
