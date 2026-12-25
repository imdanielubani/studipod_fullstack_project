import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as SearchApiModule from '@/features/app-shell/api/search-api';
import type { RemoteSearch, SearchRequest } from '@/features/app-shell/api/search-api';
import { searchPath } from '@/features/app-shell/api/search-api';
import { SearchPalette } from '@/features/app-shell/components/search-palette';
import { SearchPage } from '@/features/app-shell/components/shell-pages';
import { highlightParts, type SearchResult } from '@/features/app-shell/lib/search';
import {
  mergeResults,
  toHelpResults,
  toSearchResults,
  useGlobalSearch,
  type RemoteLabels,
} from '@/features/app-shell/lib/use-global-search';
import type { HelpSearchResult } from '@/features/help/api';
import { messages } from '@/i18n/messages';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

const searchMock = vi.fn<(request: SearchRequest, signal?: AbortSignal) => Promise<RemoteSearch>>();
let live = true;
vi.mock('@/features/app-shell/api/search-api', async (importOriginal) => {
  const actual = await importOriginal<typeof SearchApiModule>();
  return {
    ...actual,
    isSearchLive: () => live,
    loadSearchApi: () => ({ search: searchMock }),
  };
});

// The Help centre's own search (published articles, from the admin console).
const helpSearchMock = vi.fn<(query: string) => Promise<HelpSearchResult>>();
vi.mock('@/features/help/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadHelpApi: () => Promise.resolve({ search: helpSearchMock }),
}));

const HELP_ANSWER: HelpSearchResult = {
  query: 'leave group',
  total: 1,
  items: [
    {
      slug: 'leave-a-group',
      title: 'Leave a group',
      summary: 'Step out any time…',
      topic: { key: 'groups', title: 'Study groups', icon: 'groups' },
    },
  ],
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const ANSWER: RemoteSearch = {
  query: 'sarah',
  sections: [
    {
      type: 'people',
      items: [
        {
          id: 'u1',
          title: 'Sarah Kelly',
          subtitle: 'Final FRCA',
          initials: 'SK',
          photoUrl: 'https://media.example.com/sarah.webp',
          relation: 'connected',
        },
      ],
      nextCursor: '10',
    },
    {
      type: 'chats',
      items: [
        {
          id: 'c1',
          title: 'Sarah Kelly',
          subtitle: null,
          initials: 'SK',
          photoUrl: null,
          kind: 'direct',
        },
      ],
      nextCursor: null,
    },
  ],
};

const LABELS: RemoteLabels = {
  relation: (relation) => `rel:${relation}`,
  chat: (kind) => `chat:${kind}`,
  members: (count) => `${count} members`,
  date: () => '20 Dec, 18:00',
  post: (kind) => `kind:${kind}`,
  ago: () => '3 hours ago',
};

const POST_ITEM = {
  id: 'post1',
  title: 'Pharmacology flashcards for tonight',
  subtitle: 'Chloé Martin',
  initials: 'CM',
  photoUrl: 'https://media.example.com/chloe.webp',
  thumbnailUrl: 'https://private.example.com/feed/one.jpg?signed=1',
  createdAt: '2026-12-19T09:00:00.000Z',
  kind: 'post' as const,
  authorId: 'u9',
};

beforeEach(() => {
  live = true;
  push.mockClear();
  searchMock.mockReset();
  helpSearchMock.mockReset().mockResolvedValue({ query: '', items: [], total: 0 });
});

describe('search helpers', () => {
  it('asks the server with the search, sections, limit and cursor', () => {
    expect(searchPath({ q: 'sarah kelly' })).toBe('/search?q=sarah+kelly');
    expect(searchPath({ q: '50%', types: ['people'], limit: 10, cursor: '10' })).toBe(
      '/search?q=50%25&types=people&limit=10&cursor=10',
    );
  });

  it('opens each kind of result on its own page', () => {
    const rows = toSearchResults(
      [
        { type: 'people', items: [{ ...item('u1'), relation: 'connected' }], nextCursor: null },
        { type: 'exams', items: [item('gb-final-frca')], nextCursor: null },
        { type: 'groups', items: [{ ...item('g1'), memberCount: 3 }], nextCursor: null },
        {
          type: 'sessions',
          items: [{ ...item('s1'), startsAt: '2026-12-20T18:00:00Z' }],
          nextCursor: null,
        },
        { type: 'chats', items: [{ ...item('c1'), kind: 'group' }], nextCursor: null },
      ],
      LABELS,
    );
    expect(rows.map((row) => [row.section, row.href])).toEqual([
      ['people', '/people/u1'],
      ['exams', '/exams/gb-final-frca'],
      ['groups', '/groups/g1'],
      ['sessions', '/sessions/s1'],
      ['chats', '/messages/c1'],
    ]);
    expect(rows[0]?.subtitle).toBe('rel:connected · Detail');
    expect(rows[2]?.subtitle).toBe('Detail · 3 members');
    expect(rows[3]?.subtitle).toBe('Detail · 20 Dec, 18:00');
    expect(rows[4]).toMatchObject({ subtitle: 'chat:group', icon: 'groups' });
    expect(rows[0]?.avatar?.photoUrl).toBe('https://media.example.com/u1.webp');
  });

  it('shows a post with its author, preview and time, opening the post', () => {
    const rows = toSearchResults(
      [
        {
          type: 'posts',
          items: [POST_ITEM, { ...POST_ITEM, id: 'reel1', title: '', kind: 'reel' }],
          nextCursor: null,
        },
      ],
      LABELS,
    );
    expect(rows[0]).toMatchObject({
      section: 'posts',
      label: 'Pharmacology flashcards for tonight',
      subtitle: 'Chloé Martin · 3 hours ago',
      href: '/feed/posts/post1',
      thumbnailUrl: 'https://private.example.com/feed/one.jpg?signed=1',
      avatar: { initials: 'CM', photoUrl: 'https://media.example.com/chloe.webp' },
    });
    // No caption: it reads as a post or a reel.
    expect(rows[1]).toMatchObject({ label: 'kind:reel', href: '/feed/posts/reel1' });
  });

  it('merges server and device results in section order, once per label', () => {
    const row = (id: string, section: SearchResult['section'], label: string): SearchResult => ({
      id,
      section,
      label,
      href: '/home',
    });
    const merged = mergeResults(
      [row('1', 'chats', 'Sarah'), row('2', 'people', 'Sarah')],
      [row('3', 'actions', 'Add availability'), row('4', 'pages', 'Home')],
      [row('5', 'actions', 'add availability')],
    );
    expect(merged.map((result) => result.id)).toEqual(['2', '1', '4', '3']);
    const withPost = mergeResults(
      [row('6', 'exams', 'Pharm'), row('7', 'posts', 'Pharm notes')],
      [row('8', 'people', 'Pharm Person')],
    );
    expect(withPost.map((result) => result.section)).toEqual(['people', 'posts', 'exams']);
  });

  it('opens a Help hit on its article', () => {
    expect(toHelpResults(HELP_ANSWER.items)).toEqual([
      {
        id: 'help-leave-a-group',
        section: 'help',
        label: 'Leave a group',
        subtitle: 'Study groups',
        href: '/help/articles/leave-a-group',
        icon: 'help',
      },
    ]);
  });

  it('marks what matched, ignoring case and accents', () => {
    expect(highlightParts('Chloé Martin', 'chloe')).toEqual([
      { text: 'Chloé', isMatch: true },
      { text: ' Martin', isMatch: false },
    ]);
    expect(highlightParts('Sarah Kelly', 'KEL sar')).toEqual([
      { text: 'Sar', isMatch: true },
      { text: 'ah ', isMatch: false },
      { text: 'Kel', isMatch: true },
      { text: 'ly', isMatch: false },
    ]);
    expect(highlightParts('Sarah', '  ')).toEqual([{ text: 'Sarah', isMatch: false }]);
  });
});

function item(id: string) {
  return {
    id,
    title: `Title ${id}`,
    subtitle: 'Detail',
    initials: 'TT',
    photoUrl: `https://media.example.com/${id}.webp`,
  };
}

describe('useGlobalSearch', () => {
  it('waits for 2 characters, then for typing to pause, and asks once', async () => {
    searchMock.mockResolvedValue(ANSWER);
    const { result, rerender } = renderHook(({ text }) => useGlobalSearch(text), {
      wrapper,
      initialProps: { text: '' },
    });
    expect(result.current.status).toBe('idle');
    rerender({ text: 's' });
    expect(result.current.status).toBe('short');
    rerender({ text: 'sa' });
    rerender({ text: 'sar' });
    rerender({ text: ' sarah ' });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock.mock.calls[0]?.[0]).toEqual({ q: 'sarah', limit: 5 });
    expect(result.current.results.map((row) => row.section)).toEqual(['people', 'chats']);
    expect(result.current.cursors).toEqual({ people: '10' });
  });

  it('cancels an answer no longer needed', async () => {
    const signals: AbortSignal[] = [];
    searchMock.mockImplementation((_request, signal) => {
      if (signal) signals.push(signal);
      return new Promise(() => undefined);
    });
    const { rerender } = renderHook(({ text }) => useGlobalSearch(text), {
      wrapper,
      initialProps: { text: 'sarah' },
    });
    await waitFor(() => expect(searchMock).toHaveBeenCalledTimes(1));
    rerender({ text: 'maya' });
    await waitFor(() => expect(searchMock).toHaveBeenCalledTimes(2));
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
  });

  it('keeps device results and offers Try again when the server fails', async () => {
    searchMock.mockRejectedValueOnce(new Error('down')).mockResolvedValue(ANSWER);
    const { result } = renderHook(() => useGlobalSearch('settings'), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.results.some((row) => row.label === 'Settings')).toBe(true);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(searchMock).toHaveBeenCalledTimes(2);
  });

  it('finds Help articles with the Help centre’s search, not the fixed list', async () => {
    searchMock.mockResolvedValue({ query: 'leave group', sections: [] });
    helpSearchMock.mockResolvedValue(HELP_ANSWER);
    const { result } = renderHook(() => useGlobalSearch('leave group'), { wrapper });
    await waitFor(() =>
      expect(result.current.results.some((row) => row.id === 'help-leave-a-group')).toBe(true),
    );
    expect(helpSearchMock).toHaveBeenCalledWith('leave group');
    expect(result.current.results.find((row) => row.section === 'help')).toMatchObject({
      label: 'Leave a group',
      subtitle: 'Study groups',
      href: '/help/articles/leave-a-group',
    });
    // The fixed article about video pauses isn't searched on the device any more.
    helpSearchMock.mockResolvedValue({ query: 'video session pause', items: [], total: 0 });
    const { result: video } = renderHook(() => useGlobalSearch('video session pause'), {
      wrapper,
    });
    await waitFor(() => expect(video.current.status).toBe('ready'));
    expect(video.current.results.some((row) => row.section === 'help')).toBe(false);
  });

  it('keeps the other results when the Help search fails', async () => {
    searchMock.mockResolvedValue(ANSWER);
    helpSearchMock.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useGlobalSearch('sarah'), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(helpSearchMock).toHaveBeenCalled());
    expect(result.current.results.map((row) => row.section)).toEqual(['people', 'chats']);
  });

  it('finds the fixed Help articles in sample mode', () => {
    live = false;
    const { result } = renderHook(() => useGlobalSearch('video session pause'), { wrapper });
    expect(result.current.results.find((row) => row.section === 'help')).toMatchObject({
      id: 'help-video-pause',
      href: '/help/articles/video-pause',
    });
    expect(helpSearchMock).not.toHaveBeenCalled();
  });

  it('searches the built-in examples without the API, as before', () => {
    live = false;
    const { result } = renderHook(() => useGlobalSearch('pharm'), { wrapper });
    expect(result.current.status).toBe('ready');
    expect(result.current.results.map((row) => row.id)).toEqual([
      'p-sk',
      'p-mt',
      'g-pharm',
      'r-soe',
      'a-book',
    ]);
    expect(searchMock).not.toHaveBeenCalled();
    const { result: availability } = renderHook(() => useGlobalSearch('availability'), {
      wrapper,
    });
    expect(
      availability.current.results.filter((row) => row.label === 'Add availability'),
    ).toHaveLength(1);
  });
});

describe('search pop-up and page', () => {
  it('shows skeleton rows, then the server’s results, and opens the chosen one', async () => {
    let answer: (value: RemoteSearch) => void = () => undefined;
    searchMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    render(<SearchPalette open onClose={() => undefined} />, { wrapper });
    const input = screen.getByRole('combobox', { name: 'Search StudiPod' });
    expect(document.activeElement).toBe(input);
    expect(screen.getByText(/Search people, posts, exams/)).toBeTruthy();
    fireEvent.change(input, { target: { value: 's' } });
    expect(screen.getByText('Type at least 2 characters.')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'sarah' } });
    expect(screen.getByRole('status', { busy: true })).toBeTruthy();
    await waitFor(() => expect(searchMock).toHaveBeenCalled());
    act(() => answer(ANSWER));
    const person = await screen.findByRole('option', { name: /Sarah Kelly · Study partner/ });
    expect(person.getAttribute('aria-selected')).toBe('true');
    expect(person.querySelector('mark')?.textContent).toBe('Sarah');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(
      screen.getByRole('option', { name: /Sarah Kelly · Chat/ }).getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/messages/c1');
  });

  it('lists posts after people, with the match marked, and opens the post', async () => {
    searchMock.mockResolvedValue({
      query: 'pharmacology',
      sections: [
        { type: 'people', items: [], nextCursor: null },
        { type: 'posts', items: [POST_ITEM], nextCursor: null },
        { type: 'exams', items: [{ ...item('e1'), title: 'Pharmacology MCQ' }], nextCursor: null },
      ],
    });
    render(<SearchPalette open onClose={() => undefined} />, { wrapper });
    const input = screen.getByRole('combobox', { name: 'Search StudiPod' });
    fireEvent.change(input, { target: { value: 'pharmacology' } });
    const post = await screen.findByRole('option', {
      name: /Pharmacology flashcards for tonight · Chloé Martin/,
    });
    const groups = screen
      .getAllByRole('group')
      .map((group) => group.getAttribute('aria-labelledby'));
    expect(groups.findIndex((id) => id?.endsWith('-posts'))).toBeLessThan(
      groups.findIndex((id) => id?.endsWith('-exams')),
    );
    expect(screen.getByText('Posts')).toBeTruthy();
    expect(post.querySelector('mark')?.textContent).toBe('Pharmacology');
    expect(post.querySelector('img[src*="feed/one.jpg"]')).toBeTruthy();
    expect(post.getAttribute('href')).toBe('/feed/posts/post1');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/feed/posts/post1');
  });

  it('says when nothing matches', async () => {
    searchMock.mockResolvedValue({ query: 'zzzz', sections: [] });
    render(<SearchPalette open onClose={() => undefined} />, { wrapper });
    fireEvent.change(screen.getByRole('combobox', { name: 'Search StudiPod' }), {
      target: { value: 'zzzz' },
    });
    expect(await screen.findByText(/No results for “zzzz”/)).toBeTruthy();
  });

  it('never raises the keyboard by itself on touch screens', () => {
    globalThis.__touchScreen = true;
    render(<SearchPalette open onClose={() => undefined} />, { wrapper });
    const input = screen.getByRole('combobox', { name: 'Search StudiPod' });
    expect(document.activeElement).not.toBe(input);
  });

  it('shows more of one section on the Search page', async () => {
    searchMock.mockImplementation((request) =>
      Promise.resolve(
        request.cursor
          ? {
              query: 'sarah',
              sections: [
                {
                  type: 'people',
                  items: [{ ...item('u2'), title: 'Sarah Moore' }],
                  nextCursor: null,
                },
              ],
            }
          : ANSWER,
      ),
    );
    render(<SearchPage />, { wrapper });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search StudiPod' }), {
      target: { value: 'sarah' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: /Sarah Moore/ })).toBeTruthy();
    expect(searchMock).toHaveBeenLastCalledWith(
      { q: 'sarah', types: ['people'], limit: 10, cursor: '10' },
      expect.anything(),
    );
    expect(searchMock.mock.calls[0]?.[0]).toEqual({ q: 'sarah', limit: 10 });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
  });
});
