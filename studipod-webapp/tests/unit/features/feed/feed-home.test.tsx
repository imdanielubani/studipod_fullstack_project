import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedHome } from '@/features/feed/components/home/feed-home';
import { visibleFeedPosts } from '@/features/feed/components/home/feed-filters';
import { emptyKindOf } from '@/features/feed/components/home/feed-preview';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { isFresh } from '@/features/feed/lib/expiry';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { resetStoriesApi } from '@/features/feed/api/stories';
import { FEED_POSTS, MY_POSTS, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';
import { CAN_POST, createFixtureFeedApi } from '../../../support/mocks/feed/fixture-feed-api';
import { createSampleStoriesApi } from '../../../support/mocks/feed/sample-stories-api';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';
import { messages } from '@/i18n/messages';
import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';

// The Feed, your posting status and saves go to this Feed API fake.
const feed = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/feed/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isFeedLive: () => true,
  feedSource: () => 'http',
  getFeedApi: () => feed.api,
}));

const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: (content: unknown) => notifyInfo(content),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

// The suggestions are another area's; the home only places them.
vi.mock('@/features/feed/components/people/suggestions', () => ({
  SuggestionsRail: () => <div data-testid="suggestions-rail" />,
  SuggestionsStrip: () => <div data-testid="suggestions-strip" />,
}));

const INITIAL_FEED = useFeedStore.getState();
const NO_FILTERS = { deleted: {}, notInterested: {}, muted: {}, blocked: {} };

type FixtureFeedApi = ReturnType<typeof createFixtureFeedApi>;
const installFeedApi = (options?: Parameters<typeof createFixtureFeedApi>[0]): FixtureFeedApi => {
  const api = createFixtureFeedApi(options);
  feed.api = api;
  return api;
};

/** The Feed once its posts have loaded. */
async function renderReady() {
  const view = renderHome();
  await screen.findByRole('heading', { name: 'Stories' });
  return view;
}

function renderHome() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  return render(wrap(<FeedHome />));
}

beforeEach(() => {
  seedSampleFeed();
  installFeedApi();
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  useStoryUi.setState({ overlay: null });
  resetStoriesApi(createSampleStoriesApi());
  notifyInfo.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('feed states', () => {
  it('knows the whole-page empty states', () => {
    expect(emptyKindOf('offlineEmpty')).toBe('offlineEmpty');
    expect(emptyKindOf('noExam')).toBe('noExam');
    expect(emptyKindOf('offline')).toBeNull();
    expect(emptyKindOf('default')).toBeNull();
  });
});

describe('feed order', () => {
  it('puts posts shared this visit first and drops what you skipped', () => {
    const mine = {
      ...MY_POSTS[0]!,
      id: 'post-me-new',
      ago: 'Just now',
      postedAt: new Date().toISOString(),
    };
    const [first, second] = FEED_POSTS;
    const posts = visibleFeedPosts([mine], FEED_POSTS, {
      ...NO_FILTERS,
      deleted: { [first!.id]: true },
      blocked: { [second!.authorId]: true },
    });
    expect(posts[0]).toBe(mine);
    expect(posts.some((post) => post.id === first!.id)).toBe(false);
    expect(posts.some((post) => post.authorId === second!.authorId)).toBe(false);
  });

  it('never shows the same post twice', () => {
    const posts = visibleFeedPosts([FEED_POSTS[0]!], FEED_POSTS, NO_FILTERS);
    expect(new Set(posts.map((post) => post.id)).size).toBe(posts.length);
    expect(posts).toHaveLength(FEED_POSTS.filter((post) => isFresh(post)).length);
  });

  it('leaves out posts more than 24 hours old', () => {
    const old = { ...FEED_POSTS[0]!, id: 'old', ago: '1 day ago' };
    const fresh = { ...FEED_POSTS[0]!, id: 'fresh', ago: '23 hours ago' };
    const ids = visibleFeedPosts([], [old, fresh], NO_FILTERS).map((post) => post.id);
    expect(ids).toEqual(['fresh']);
  });
});

describe('Feed home', () => {
  it('shows the title, stories, posts and suggestions, with no composer row', async () => {
    await renderReady();
    expect(screen.getByRole('heading', { level: 1, name: 'Feed' })).toBeTruthy();
    expect(screen.getByTestId('suggestions-rail')).toBeTruthy();
    expect(screen.getByTestId('suggestions-strip')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Create a post for/ })).toBeNull();
    expect(screen.queryByText(/Share a photo or video/)).toBeNull();
    expect(screen.queryByText(/Share something with/)).toBeNull();
  });

  it('keeps the tab-page bar on phones: the app icon, bell and avatar, with the Feed search', async () => {
    await renderReady();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Feed',
      isTabPage: true,
      hasTabBar: true,
      searchHref: '/feed/search',
      searchLabel: messages.Feed.Home.search,
    });
  });

  it('shows "N new posts" and reveals them', async () => {
    const api = installFeedApi();
    api.newCount.mockResolvedValue({ count: 3 });
    await renderReady();
    const pill = await screen.findByRole('button', { name: /3 new posts/ });
    fireEvent.click(pill);
    await waitFor(() => expect(screen.queryByRole('button', { name: /new posts/ })).toBeNull());
  });

  it('explains why you cannot post while your email is unverified', async () => {
    installFeedApi({ status: { ...CAN_POST, canPost: false, reason: 'emailNotVerified' } });
    await renderReady();
    expect(await screen.findByRole('button', { name: 'Resend email' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Stories.tray.addStory }));
    expect(useFeedUi.getState().overlay).toBeNull();
    expect(useStoryUi.getState().overlay).toBeNull();
    expect(notifyInfo).toHaveBeenCalledTimes(1);
  });

  it('tries again after an error', async () => {
    const api = installFeedApi();
    api.home.mockRejectedValueOnce(new Error('offline'));
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: messages.Feed.States.tryAgain }));
    expect(await screen.findByRole('heading', { name: 'Stories' })).toBeTruthy();
    expect(api.home).toHaveBeenCalledTimes(2);
  });

  it('shows the noExam empty state when you have no exams and no posts', async () => {
    installFeedApi({ home: [], status: { ...CAN_POST, exams: [] } });
    renderHome();
    expect(await screen.findByText(messages.Feed.Empty.openDirectory)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Stories' })).toBeNull();
  });

  it('opens New post from Write the first post in an empty Feed column', async () => {
    installFeedApi({ home: [] });
    renderHome();
    expect(await screen.findByText(messages.Feed.Empty.noPostsInlineBody)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Empty.writeFirst }));
    expect(useFeedUi.getState().overlay).toMatchObject({ kind: 'composer', mode: 'post' });
  });

  it('opens Quick and closes it with Escape, giving focus back', async () => {
    await renderReady();
    const quick = await screen.findByRole('button', { name: messages.Feed.Quick.open });
    fireEvent.click(quick);
    expect(screen.getByRole('list', { name: messages.Feed.Quick.menuLabel })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('list', { name: messages.Feed.Quick.menuLabel })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: messages.Feed.Quick.open }),
    );
  });

  it('shows the Quick button over the working Feed only', async () => {
    const quickName = messages.Feed.Quick.open;
    const loadingApi = installFeedApi();
    loadingApi.home.mockImplementation(() => new Promise(() => undefined));
    const loading = renderHome();
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('button', { name: quickName })).toBeNull();
    loading.unmount();

    installFeedApi().home.mockRejectedValue(new Error('offline'));
    const error = renderHome();
    await screen.findByRole('button', { name: messages.Feed.States.tryAgain });
    expect(screen.queryByRole('button', { name: quickName })).toBeNull();
    error.unmount();

    for (const reason of ['emailNotVerified', 'paused'] as const) {
      installFeedApi({ status: { ...CAN_POST, canPost: false, reason } });
      const blocked = await renderReady();
      expect(screen.queryByRole('button', { name: quickName })).toBeNull();
      blocked.unmount();
    }

    installFeedApi();
    await renderReady();
    expect(await screen.findByRole('button', { name: quickName })).toBeTruthy();
  });

  it('puts the Quick menu on the page itself, so its scrim covers the side menu too', async () => {
    const { container } = await renderReady();
    fireEvent.click(await screen.findByRole('button', { name: messages.Feed.Quick.open }));
    const list = screen.getByRole('list', { name: messages.Feed.Quick.menuLabel });
    expect(container.contains(list)).toBe(false);
    expect(document.body.contains(list)).toBe(true);
  });

  it('opens New reel from Quick', async () => {
    await renderReady();
    fireEvent.click(await screen.findByRole('button', { name: messages.Feed.Quick.open }));
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Quick.createReel }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'composer', mode: 'reel' });
  });

  it('offers Create post, Create reel and Add to your story in Quick, in that order', async () => {
    await renderReady();
    fireEvent.click(await screen.findByRole('button', { name: messages.Feed.Quick.open }));
    const list = screen.getByRole('list', { name: messages.Feed.Quick.menuLabel });
    const names = Array.from(list.querySelectorAll('li')).map((item) => item.textContent);
    expect(names.slice(0, 3)).toEqual([
      messages.Feed.Quick.createPost,
      messages.Feed.Quick.createReel,
      messages.Feed.Quick.createStory,
    ]);
    fireEvent.click(within(list).getByRole('button', { name: messages.Feed.Quick.createStory }));
    expect(useStoryUi.getState().overlay).toEqual({ kind: 'create' });
    expect(screen.queryByRole('list', { name: messages.Feed.Quick.menuLabel })).toBeNull();
  });

  it('saves a post from the bookmark on its card', async () => {
    const api = installFeedApi();
    await renderReady();
    expect(Object.keys(useFeedStore.getState().saved)).toHaveLength(0);
    fireEvent.click(
      (await screen.findAllByRole('button', { name: messages.Feed.PostCard.save }))[0]!,
    );
    expect(Object.keys(useFeedStore.getState().saved)).toHaveLength(1);
    const saved = screen.getAllByRole('button', { name: messages.Feed.PostCard.unsave })[0]!;
    expect(saved.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(api.save).toHaveBeenCalledWith(expect.any(String), true));
  });

  it("opens New story from Your story and a partner's stories from their circle", async () => {
    await renderReady();
    fireEvent.click(await screen.findByRole('button', { name: 'Watch Chidi Okafor’s story, new' }));
    expect(useStoryUi.getState().overlay).toMatchObject({ kind: 'viewer' });
    act(() => useStoryUi.getState().close());
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Stories.tray.addStory }));
    expect(useStoryUi.getState().overlay).toEqual({ kind: 'create' });
  });
});

describe('feed activity in Notifications', () => {
  it('files feed kinds under the Feed filter', () => {
    const item = (type: string) => ({
      id: type,
      type,
      title: '',
      body: '',
      href: '/feed',
      isUnread: false,
      createdAt: '2026-12-17T09:00:00Z',
      actor: null,
    });
    expect(kindOf('feed.comment').category).toBe('feed');
    expect(kindOf('feed.follow').isRequest).toBe(true);
    expect(matchesFilter(item('feed.like'), 'feed')).toBe(true);
    expect(matchesFilter(item('session.feedback'), 'feed')).toBe(false);
  });
});
