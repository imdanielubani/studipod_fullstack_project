import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as PartnersApiModule from '@/features/matching/api';
import { FeedSearch } from '@/features/feed/components/people/search-page';
import { SuggestedForYou } from '@/features/feed/components/people/suggested-page';
import { SuggestionsRail, SuggestionsStrip } from '@/features/feed/components/people/suggestions';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';
import { createFixtureFeedApi } from '../../../support/mocks/feed/fixture-feed-api';
import { SharedPostCard } from '@/features/messaging/components/feed-chat-parts';
import { MutedAndBlocked } from '@/features/settings/components/sections/muted-and-blocked';
import { messages } from '@/i18n/messages';
import { createMockPartnersApi } from '../../../support/mocks/matching/mock-partners-api';

const notifyCalls = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifyCalls(content),
    info: (content: unknown) => notifyCalls(content),
    error: (content: unknown) => notifyCalls(content),
    dismiss: vi.fn(),
  },
}));

// Suggestions and blocks come from Find partners' API: the test mock, at once.
const partners = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  return { ...actual, loadPartnersApi: () => Promise.resolve(partners.api) };
});

// Mutes and shared posts come from the Feed API fake.
const feed = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/feed/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isFeedLive: () => true,
  feedSource: () => 'http',
  getFeedApi: () => feed.api,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/search',
}));

function renderWithIntl(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const initialFeed = useFeedStore.getState();

beforeEach(() => {
  seedSampleFeed();
  partners.api = createMockPartnersApi({ latencyMs: 0, preview: () => 'default' });
  feed.api = createFixtureFeedApi();
  useFeedStore.setState(initialFeed, true);
  notifyCalls.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

const partnersApi = () => partners.api as ReturnType<typeof createMockPartnersApi>;
const NO_ONE = { items: [], total: 0, page: 1, pageSize: 20 };

describe('Suggestions rail and strip', () => {
  it('lists suggestions with Follow, which sends a request and shows Requested', async () => {
    renderWithIntl(<SuggestionsRail />);
    expect(await screen.findByRole('heading', { name: 'Suggested for you' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'From all of StudiPod' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See all suggestions' }).getAttribute('href')).toBe(
      '/feed/suggested',
    );

    const follow = (await screen.findAllByRole('button', { name: /^Follow / }))[0]!;
    const name = follow
      .getAttribute('aria-label')!
      .replace(/^Follow /, '')
      .split(':')[0];
    fireEvent.click(follow);
    const requested = await screen.findByRole('button', {
      name: new RegExp(`Cancel your study partner request to ${name}`),
    });
    expect(requested.textContent).toBe('Requested');
  });

  it('shows nothing when there is nobody to suggest', async () => {
    const discover = vi.spyOn(partnersApi(), 'discover').mockResolvedValue(NO_ONE as never);
    const { container } = renderWithIntl(
      <>
        <SuggestionsRail />
        <SuggestionsStrip />
      </>,
    );
    await waitFor(() => expect(discover).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('strip cards open profiles', async () => {
    renderWithIntl(<SuggestionsStrip />);
    const links = await screen.findAllByRole('link', { name: /\w/ });
    expect(links.some((link) => link.getAttribute('href')?.startsWith('/people/'))).toBe(true);
  });
});

describe('Suggested for you', () => {
  it('shows the empty state when there is nobody to suggest', async () => {
    vi.spyOn(partnersApi(), 'discover').mockResolvedValue(NO_ONE as never);
    renderWithIntl(<SuggestedForYou />);
    expect(await screen.findByText('No suggestions right now')).toBeTruthy();
  });

  it('retries after an error, loading first', async () => {
    const discover = vi.spyOn(partnersApi(), 'discover').mockRejectedValue(new Error('offline'));
    renderWithIntl(<SuggestedForYou />);
    // The list is asked for again once before Try again shows.
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(alert.textContent).toContain('We couldn’t load suggestions');
    discover.mockImplementation(() => new Promise(() => undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect((await screen.findByRole('status')).textContent).toContain('Loading suggestions');
  });
});

describe('Feed search', () => {
  it('shows recent searches, removes one and clears them all', () => {
    useFeedStore.setState({ recentSearches: ['oxygen cascade', 'brachial plexus'] });
    renderWithIntl(<FeedSearch initialQuery="" initialTab="top" />);
    expect(screen.getByRole('heading', { name: 'Recent' })).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove “oxygen cascade” from recent searches' }),
    );
    expect(useFeedStore.getState().recentSearches).not.toContain('oxygen cascade');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('No recent searches')).toBeTruthy();
  });
});

describe('Muted and blocked', () => {
  it('shows No one muted when nobody is muted', async () => {
    renderWithIntl(<MutedAndBlocked />);
    expect(await screen.findByText('No one muted')).toBeTruthy();
  });
});

describe('Shared post in Messages', () => {
  it('shows the author, caption and View post opening the post', () => {
    renderWithIntl(<SharedPostCard postId="post-chidi-ultrasound" />);
    const card = screen.getByRole('article', { name: 'Post by Chidi Okafor' });
    expect(card.textContent).toContain('ultrasound physics');
    expect(
      within(card).getByRole('link', { name: 'View Chidi Okafor’s post' }).getAttribute('href'),
    ).toBe('/feed/posts/post-chidi-ultrasound');
  });

  it('says when the post is gone', async () => {
    renderWithIntl(<SharedPostCard postId="nope" />);
    expect(await screen.findByText('This post isn’t available any more.')).toBeTruthy();
  });
});
