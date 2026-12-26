import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSampleStoriesApi } from '../../../support/mocks/feed/sample-stories-api';
import { resetStoriesApi } from '@/features/feed/api/stories';
import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';
import { StoryViewerOverlay } from '@/features/feed/components/stories/story-viewer';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { findPost } from '../../../support/fixtures/feed/sample-feed';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import type { FeedPost } from '@/features/feed/lib/types';
import { messages } from '@/i18n/messages';
import { MY_POSTS, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_FEED = useFeedStore.getState();

function wrap(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** Every video `pause()` was called on. */
const paused = new Set<HTMLMediaElement>();

/** A stand-in for window.visualViewport, so a test can open the on-screen keyboard. */
class FakeViewport extends EventTarget {
  height = window.innerHeight;
  width = window.innerWidth;
  offsetTop = 0;
  offsetLeft = 0;
  scale = 1;
  keyboard(px: number) {
    this.height = window.innerHeight - px;
    this.dispatchEvent(new Event('resize'));
  }
}

/** jsdom has no IntersectionObserver: everything observed is fully on screen. */
class OnScreenObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

let viewport: FakeViewport;

beforeEach(() => {
  seedSampleFeed();
  useFeedStore.setState({ myPosts: MY_POSTS });
  paused.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    paused.add(this);
  });
  viewport = new FakeViewport();
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  vi.stubGlobal('IntersectionObserver', OnScreenObserver);
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  useStoryUi.setState({ overlay: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'visualViewport');
  resetStoriesApi();
});

describe('Post viewer on phones keeps a video playing', () => {
  const VIDEO_POST: FeedPost = (() => {
    const base = findPost('post-priya-cascade')!;
    const media = base.media[0]!;
    return {
      ...base,
      id: 'post-video-clip',
      media: [{ ...media, src: '/clip.mp4' } as FeedPost['media'][number]],
    };
  })();

  it('through the comments sheet and the keyboard', () => {
    globalThis.__mediaMatches = false;
    useFeedStore.setState({ myPosts: [VIDEO_POST] });
    wrap(<FeedOverlayHost />);
    act(() => useFeedUi.getState().open({ kind: 'viewer', postId: VIDEO_POST.id }));
    const video = document.querySelector<HTMLVideoElement>('dialog video')!;
    expect(video).not.toBeNull();

    // The field under the post rides on the keyboard; the post doesn't move or stop.
    act(() => viewport.keyboard(300));
    expect(screen.getByTestId('post-comment-bar').style.transform).toBe('translateY(-300px)');
    act(() => viewport.keyboard(0));
    paused.clear();

    fireEvent.click(screen.getAllByRole('button', { name: /^Comments, / })[0]!);
    expect(screen.getByRole('heading', { name: /^Comments/ })).toBeTruthy();
    // The post above the sheet is the same, still playing video.
    const back = screen.getByRole('button', { name: 'Back to the post' });
    expect(back.parentElement!.querySelector('video')).toBe(video);
    expect(video.isConnected).toBe(true);
    expect(paused.has(video)).toBe(false);

    act(() => viewport.keyboard(300));
    expect(paused.has(video)).toBe(false);
    act(() => viewport.keyboard(0));

    fireEvent.click(back);
    expect(screen.queryByRole('button', { name: 'Back to the post' })).toBeNull();
    expect(document.querySelector('dialog video')).toBe(video);
    expect(paused.has(video)).toBe(false);
  });
});

describe('Story video keeps playing while you reply', () => {
  const soon = () => new Date(Date.now() + 3_600_000).toISOString();

  async function openVideoStory() {
    resetStoriesApi(
      createSampleStoriesApi([
        {
          id: 'chidi-video',
          ownerId: 'chidi-okafor',
          kind: 'video',
          url: '/story.mp4',
          posterUrl: null,
          width: null,
          height: null,
          durationSeconds: 8,
          text: '',
          postedAt: new Date().toISOString(),
          expiresAt: soon(),
        },
        {
          id: 'chidi-photo',
          ownerId: 'chidi-okafor',
          kind: 'photo',
          url: '/story.jpg',
          posterUrl: null,
          width: null,
          height: null,
          durationSeconds: null,
          text: '',
          postedAt: new Date().toISOString(),
          expiresAt: soon(),
        },
      ]),
    );
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer(['chidi-okafor'], 'chidi-okafor'));
    await screen.findByText('Story 1 of 2');
    return document.querySelector<HTMLVideoElement>('video[src="/story.mp4"]')!;
  }

  const field = () => screen.getByRole('textbox', { name: 'Reply to Chidi Okafor’s story' });

  it('plays on behind the keyboard, starts again at its end, and moves on once you stop', async () => {
    const video = await openVideoStory();
    paused.clear();

    fireEvent.focus(field());
    act(() => viewport.keyboard(320));
    fireEvent.change(field(), { target: { value: 'Good luck' } });
    expect(paused.has(video)).toBe(false);
    expect(video.loop).toBe(true);
    // The reply field sits on the keyboard.
    expect(screen.getByTestId('story-reply-bar').style.transform).toBe('translateY(-320px)');

    // The end of the video while you type: the same story stays.
    act(() => void fireEvent.ended(video));
    expect(screen.getByText('Story 1 of 2')).toBeTruthy();

    fireEvent.change(field(), { target: { value: '' } });
    fireEvent.blur(field());
    act(() => viewport.keyboard(0));
    expect(video.loop).toBe(false);
    act(() => void fireEvent.ended(video));
    expect(await screen.findByText('Story 2 of 2')).toBeTruthy();
  });

  it('still pauses when you press pause', async () => {
    const video = await openVideoStory();
    paused.clear();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: messages.Feed.Stories.viewer.pause,
      }),
    );
    expect(paused.has(video)).toBe(true);
  });
});
