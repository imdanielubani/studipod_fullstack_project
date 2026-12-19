import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as SearchApiModule from '@/features/app-shell/api/search-api';
import type {
  RemoteSearch,
  RemoteSearchItem,
  SearchRequest,
} from '@/features/app-shell/api/search-api';
import type * as FeedApiModule from '@/features/feed/api';
import type * as PartnersApiModule from '@/features/matching/api';
import { messages } from '@/i18n/messages';

// Feed search with the API: posts come from `GET /v1/search?types=posts`, people from Discover.
const searchMock = vi.fn<(request: SearchRequest, signal?: AbortSignal) => Promise<RemoteSearch>>();
const partners = { discover: vi.fn() };

vi.mock('@/features/app-shell/api/search-api', async (importOriginal) => {
  const actual = await importOriginal<typeof SearchApiModule>();
  return { ...actual, isSearchLive: () => true, loadSearchApi: () => ({ search: searchMock }) };
});

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return { ...actual, isFeedLive: () => true, feedSource: () => 'http' };
});

vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  return { ...actual, loadPartnersApi: async () => partners };
});

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/search',
}));

const { FeedSearch } = await import('@/features/feed/components/people/search-page');
const { useFeedCache } = await import('@/features/feed/lib/feed-cache');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');

function renderSearch(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function post(id: string, title: string, overrides: Partial<RemoteSearchItem> = {}) {
  return {
    id,
    title,
    subtitle: 'Chloé Martin',
    initials: 'CM',
    photoUrl: null,
    thumbnailUrl: `https://private.example.com/feed/${id}.jpg?signed=1`,
    createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    kind: 'post' as const,
    authorId: 'author-1',
    ...overrides,
  };
}

const page = (items: RemoteSearchItem[], nextCursor: string | null): RemoteSearch => ({
  query: 'pharmacology',
  sections: [{ type: 'posts', items, nextCursor }],
});

const initialFeed = useFeedStore.getState();

beforeEach(() => {
  useFeedStore.setState(initialFeed, true);
  useFeedCache.getState().clear();
  searchMock.mockReset();
  partners.discover.mockReset();
  partners.discover.mockResolvedValue({ total: 0, facets: null, items: [] });
});

describe('Feed search with the API', () => {
  it('finds a post that was never loaded on screen, from the server, and opens it', async () => {
    searchMock.mockResolvedValue(page([post('far-away', 'Pharmacology flashcards')], null));
    renderSearch(<FeedSearch initialQuery="pharmacology" initialTab="top" />);

    const links = await screen.findAllByRole('link', { name: /Pharmacology flashcards/ });
    expect(Object.keys(useFeedCache.getState().posts)).toHaveLength(0);
    expect(searchMock).toHaveBeenCalledWith(
      { q: 'pharmacology', types: ['posts'], limit: 20 },
      expect.anything(),
    );
    const card = links[0]!;
    expect(card.getAttribute('href')).toBe('/feed/posts/far-away');
    expect(within(card).getByText('Chloé Martin')).toBeTruthy();
    expect(card.querySelector('mark')?.textContent).toBe('Pharmacology');
    expect(card.querySelector('img[src*="far-away.jpg"]')).toBeTruthy();
    // The phone grid opens the same post.
    expect(
      screen.getByRole('link', { name: 'Open Chloé Martin’s post' }).getAttribute('href'),
    ).toBe('/feed/posts/far-away');
    fireEvent.click(card);
    expect(useFeedStore.getState().recentSearches[0]).toBe('pharmacology');
  });

  it('pages posts with Show more on the Posts tab', async () => {
    searchMock.mockImplementation((request) =>
      Promise.resolve(
        request.cursor
          ? page([post('second', 'Pharmacology quiz')], null)
          : page([post('first', 'Pharmacology notes')], '20'),
      ),
    );
    renderSearch(<FeedSearch initialQuery="pharmacology" initialTab="posts" />);
    await screen.findAllByRole('link', { name: /Pharmacology notes/ });
    fireEvent.click(screen.getByRole('button', { name: 'Show more posts' }));
    expect(await screen.findByRole('link', { name: /Pharmacology quiz/ })).toBeTruthy();
    expect(searchMock).toHaveBeenLastCalledWith(
      { q: 'pharmacology', types: ['posts'], limit: 20, cursor: '20' },
      expect.anything(),
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Show more posts' })).toBeNull(),
    );
  });

  it('leaves out posts hidden during this visit and says when none match', async () => {
    useFeedStore.setState({ hidden: { gone: true } });
    searchMock.mockResolvedValue(page([post('gone', 'Pharmacology hidden')], null));
    renderSearch(<FeedSearch initialQuery="pharmacology" initialTab="posts" />);
    expect(await screen.findByText('No results for “pharmacology”')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Pharmacology hidden/ })).toBeNull();
  });

  it('offers Try again when posts can’t be searched', async () => {
    searchMock
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(page([post('back', 'Pharmacology is back')], null));
    renderSearch(<FeedSearch initialQuery="pharmacology" initialTab="posts" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /Pharmacology is back/ })).toBeTruthy();
  });

  it('asks only once 2 characters are typed', async () => {
    renderSearch(<FeedSearch initialQuery="p" initialTab="top" />);
    await waitFor(() => expect(partners.discover).toHaveBeenCalled());
    expect(searchMock).not.toHaveBeenCalled();
  });
});
