import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedHome } from '@/features/feed/components/home/feed-home';
import {
  NEW_POSTS,
  sharedThisVisit,
  visibleFeedPosts,
} from '@/features/feed/components/home/feed-home-sample';
import {
  emptyKindOf,
  parseFeedPreview,
  postingStateOf,
} from '@/features/feed/components/home/feed-preview';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { isFresh } from '@/features/feed/lib/expiry';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { resetStoriesApi } from '@/features/feed/api/stories';
import { FEED_POSTS, MY_POSTS } from '@/features/feed/lib/sample-feed';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';
import { messages } from '@/i18n/messages';
import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';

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

function renderHome(preview?: Parameters<typeof FeedHome>[0]['preview']) {
  // The app always has a query client (AppProviders); on the sample it never fetches.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  return render(wrap(<FeedHome preview={preview} />));
}

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  useStoryUi.setState({ overlay: null });
  resetStoriesApi();
  notifyInfo.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('feed previews', () => {
  it('reads ?preview= and falls back to the Feed', () => {
    expect(parseFeedPreview('noExam')).toBe('noExam');
    expect(parseFeedPreview(['caughtUp', 'error'])).toBe('caughtUp');
    expect(parseFeedPreview('nope')).toBe('default');
    // Posts go live straight away: there is no "waiting for review" state any more.
    expect(parseFeedPreview('inReview')).toBe('default');
    expect(parseFeedPreview(undefined)).toBe('default');
  });

  it('knows the whole-page empty states and when posting is closed', () => {
    expect(emptyKindOf('offlineEmpty')).toBe('offlineEmpty');
    expect(emptyKindOf('offline')).toBeNull();
    expect(postingStateOf('verifyEmail')).toBe('verifyEmail');
    expect(postingStateOf('cantPost')).toBe('paused');
    expect(postingStateOf('offline')).toBe('offline');
    expect(postingStateOf('default')).toBe('allowed');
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
    expect(sharedThisVisit([mine, ...MY_POSTS])).toEqual([mine]);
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
  it('shows the title, stories, posts and suggestions, with no composer row', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: 'Feed' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Stories' })).toBeTruthy();
    expect(screen.getByTestId('suggestions-rail')).toBeTruthy();
    expect(screen.getByTestId('suggestions-strip')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Create a post for/ })).toBeNull();
    expect(screen.queryByText(/Share a photo or video/)).toBeNull();
    expect(screen.queryByText(/Share something with/)).toBeNull();
  });

  it('keeps the tab-page bar on phones: the app icon, bell and avatar, with the Feed search', () => {
    renderHome();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Feed',
      isTabPage: true,
      hasTabBar: true,
      searchHref: '/feed/search',
      searchLabel: messages.Feed.Home.search,
    });
  });

  it('pushes a removed post over the Feed, with Back', () => {
    renderHome('removed');
    expect(usePageHeaderStore.getState().header).toMatchObject({
      backHref: '/feed',
      isTabPage: false,
    });
  });

  it('shows "N new posts" and reveals them', () => {
    renderHome('newPosts');
    const pill = screen.getByRole('button', { name: new RegExp(`${NEW_POSTS.length} new posts`) });
    fireEvent.click(pill);
    expect(screen.queryByRole('button', { name: /new posts/ })).toBeNull();
  });

  it('explains why you cannot post while your email is unverified', () => {
    renderHome('verifyEmail');
    expect(screen.getByRole('button', { name: 'Resend email' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Stories.tray.addStory }));
    expect(useFeedUi.getState().overlay).toBeNull();
    expect(useStoryUi.getState().overlay).toBeNull();
    expect(notifyInfo).toHaveBeenCalledTimes(1);
  });

  it('tries again after an error', () => {
    vi.useFakeTimers();
    renderHome('error');
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.States.tryAgain }));
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('heading', { name: 'Stories' })).toBeTruthy();
  });

  it.each([
    ['noPosts', messages.Feed.Empty.writeFirst],
    ['caughtUp', messages.Feed.Empty.findPeople],
    ['noExam', messages.Feed.Empty.openDirectory],
    ['offlineEmpty', messages.Feed.Empty.tryAgain],
  ] as const)('shows the %s empty state', (preview, action) => {
    renderHome(preview);
    expect(screen.getByText(action)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Stories' })).toBeNull();
  });

  it('opens New post from Write the first post in an empty Feed column', () => {
    renderHome('noPostsInline');
    expect(screen.getByText(messages.Feed.Empty.noPostsInlineBody)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Empty.writeFirst }));
    expect(useFeedUi.getState().overlay).toMatchObject({ kind: 'composer', mode: 'post' });
  });

  it('shows a removed post with its reason', () => {
    renderHome('removed');
    expect(screen.getByRole('heading', { name: messages.Feed.States.removedTitle })).toBeTruthy();
    expect(screen.getByText(messages.Feed.States.contactSupport)).toBeTruthy();
  });

  it('opens Quick and closes it with Escape, giving focus back', () => {
    renderHome();
    const quick = screen.getByRole('button', { name: messages.Feed.Quick.open });
    fireEvent.click(quick);
    expect(screen.getByRole('list', { name: messages.Feed.Quick.menuLabel })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('list', { name: messages.Feed.Quick.menuLabel })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: messages.Feed.Quick.open }),
    );
  });

  it('shows the Quick button over the working Feed only', () => {
    const quickName = messages.Feed.Quick.open;
    for (const preview of ['loading', 'error', 'offline', 'verifyEmail', 'cantPost'] as const) {
      const { unmount } = renderHome(preview);
      expect(screen.queryByRole('button', { name: quickName })).toBeNull();
      unmount();
    }
    renderHome('default');
    expect(screen.getByRole('button', { name: quickName })).toBeTruthy();
  });

  it('puts the Quick menu on the page itself, so its scrim covers the side menu too', () => {
    const { container } = renderHome('quickMenu');
    const list = screen.getByRole('list', { name: messages.Feed.Quick.menuLabel });
    expect(container.contains(list)).toBe(false);
    expect(document.body.contains(list)).toBe(true);
  });

  it('opens New reel from Quick', () => {
    renderHome('quickMenu');
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Quick.createReel }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'composer', mode: 'reel' });
  });

  it('offers Create post, Create reel and Add to your story in Quick, in that order', () => {
    renderHome('quickMenu');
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

  it('saves a post from the bookmark on its card', () => {
    renderHome();
    expect(Object.keys(useFeedStore.getState().saved)).toHaveLength(0);
    fireEvent.click(screen.getAllByRole('button', { name: messages.Feed.PostCard.save })[0]!);
    expect(Object.keys(useFeedStore.getState().saved)).toHaveLength(1);
    const saved = screen.getAllByRole('button', { name: messages.Feed.PostCard.unsave })[0]!;
    expect(saved.getAttribute('aria-pressed')).toBe('true');
  });

  it("opens New story from Your story and a partner's stories from their circle", async () => {
    renderHome();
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
