import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as PartnersApiModule from '@/features/matching/api';
import { useSuggestionExams } from '@/features/feed/components/people/people-store';
import { FeedSearch } from '@/features/feed/components/people/search-page';
import { SuggestedForYou } from '@/features/feed/components/people/suggested-page';
import { SuggestionsRail, SuggestionsStrip } from '@/features/feed/components/people/suggestions';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { MY_EXAMS } from '@/features/feed/lib/sample-feed';
import { SharedPostCard } from '@/features/messaging/components/feed-chat-parts';
import { MutedAndBlocked } from '@/features/settings/components/sections/muted-and-blocked';
import { SAMPLE_MUTES, useSampleMutes } from '@/features/settings/lib/sample-muted';
import { messages } from '@/i18n/messages';

const notifyCalls = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifyCalls(content),
    info: (content: unknown) => notifyCalls(content),
    error: (content: unknown) => notifyCalls(content),
    dismiss: vi.fn(),
  },
}));

// Blocked users reads blocks through Find partners' API: the dev mock, at once.
vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  const { createMockPartnersApi } = await import('@/features/matching/api/mock-partners-api');
  const api = createMockPartnersApi({ latencyMs: 0, preview: () => 'default' });
  return { ...actual, loadPartnersApi: () => Promise.resolve(api) };
});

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

const lastToastTitle = () => (notifyCalls.mock.calls.at(-1)?.[0] as { title: string }).title;
const initialFeed = useFeedStore.getState();

beforeEach(() => {
  useFeedStore.setState(initialFeed, true);
  useSuggestionExams.setState({ exams: MY_EXAMS });
  useSampleMutes.setState({ mutes: SAMPLE_MUTES });
  notifyCalls.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Suggestions rail and strip', () => {
  it('lists both groups with Follow, which sends a request and shows Requested', () => {
    renderWithIntl(<SuggestionsRail />);
    expect(screen.getByRole('heading', { name: 'Suggested for you' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'From your study partners' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'From all of StudiPod' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See all suggestions' }).getAttribute('href')).toBe(
      '/feed/suggested',
    );

    fireEvent.click(screen.getByRole('button', { name: /^Follow Ifeoma Nwosu/ }));
    expect(useFeedStore.getState().requested['ifeoma-nwosu']).toBe(true);
    const requested = screen.getByRole('button', {
      name: /Cancel your study partner request to Ifeoma Nwosu/,
    });
    expect(requested.textContent).toBe('Requested');

    fireEvent.click(requested);
    expect(useFeedStore.getState().requested['ifeoma-nwosu']).toBeUndefined();
    expect(lastToastTitle()).toBe('Request to Ifeoma Nwosu cancelled');
  });

  it('shows nothing when there is nobody to suggest', () => {
    useSuggestionExams.setState({ exams: [] });
    const { container } = renderWithIntl(
      <>
        <SuggestionsRail />
        <SuggestionsStrip />
      </>,
    );
    expect(container.textContent).toBe('');
  });

  it('strip cards open profiles', () => {
    renderWithIntl(<SuggestionsStrip />);
    const links = screen.getAllByRole('link', { name: 'Marcus Green' });
    expect(links[0]?.getAttribute('href')).toBe('/people/marcus-green');
  });
});

describe('Suggested for you', () => {
  it('filters to one group with counts in the chips', () => {
    renderWithIntl(<SuggestedForYou preview="default" filter="partners" />);
    const nav = screen.getByRole('navigation', { name: 'Show suggestions' });
    const current = within(nav).getByRole('link', { name: /From your study partners/ });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(current.textContent).toBe('From your study partners (4)');
    expect(screen.queryByRole('heading', { name: 'From all of StudiPod' })).toBeNull();
  });

  it('shows the empty state, and Edit my exams brings suggestions back', () => {
    useSuggestionExams.setState({ exams: [] });
    renderWithIntl(<SuggestedForYou preview="default" filter="all" />);
    expect(screen.getByText('No suggestions right now')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit my exams' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit my exams' });
    expect(
      within(dialog)
        .getByRole('link', { name: /0 on your profile/ })
        .getAttribute('href'),
    ).toBe('/my-exams');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Final FRCA/ }));
    expect(within(dialog).getByText('1 exam on your profile')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(useSuggestionExams.getState().exams).toEqual(['Final FRCA']);
    expect(lastToastTitle()).toBe('Your exams are saved');
    expect(screen.getByRole('heading', { name: 'From your study partners' })).toBeTruthy();
  });

  it('filters exams in the dialog by search', () => {
    renderWithIntl(<SuggestedForYou preview="edit" filter="all" />);
    const dialog = screen.getByRole('dialog', { name: 'Edit my exams' });
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Search all exams' }), {
      target: { value: 'zzz' },
    });
    expect(within(dialog).getByText('No exams match “zzz”.')).toBeTruthy();
  });

  it('retries after an error, loading first', () => {
    vi.useFakeTimers();
    renderWithIntl(<SuggestedForYou preview="error" filter="all" />);
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load suggestions');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('status').textContent).toContain('Loading suggestions');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('heading', { name: 'From your study partners' })).toBeTruthy();
  });
});

describe('Feed search', () => {
  it('shows recent searches, removes one and clears them all', () => {
    renderWithIntl(<FeedSearch initialQuery="" initialTab="top" />);
    expect(screen.getByRole('heading', { name: 'Recent' })).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove “oxygen cascade” from recent searches' }),
    );
    expect(useFeedStore.getState().recentSearches).not.toContain('oxygen cascade');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('No recent searches')).toBeTruthy();
  });

  it('searches as you type, with Top, People and Posts tabs', () => {
    renderWithIntl(<FeedSearch initialQuery="" initialTab="top" />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search posts and people' }), {
      target: { value: 'oxygen cascade' },
    });
    expect(screen.getByRole('tab', { name: 'Top', selected: true })).toBeTruthy();
    expect(screen.getAllByText('oxygen cascade', { selector: 'mark' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'People' }));
    expect(screen.getByRole('tabpanel').textContent).toContain('Sarah Kelly');
    expect(window.location.search).toContain('tab=people');
  });

  it('suggests other words when nothing matches, and remembers what you searched', () => {
    renderWithIntl(<FeedSearch initialQuery="pharmacokinetcs" initialTab="top" />);
    expect(screen.getByText('No results for “pharmacokinetcs”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'pharmacokinetics' }));
    expect(useFeedStore.getState().recentSearches[0]).toBe('pharmacokinetics');
  });
});

describe('Muted and blocked', () => {
  it('shows No one muted when nobody is muted', () => {
    renderWithIntl(<MutedAndBlocked preview="empty" />);
    expect(screen.getByText('No one muted')).toBeTruthy();
  });

  it('unmutes sample and Feed mutes, and unblocks people blocked in the Feed', async () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
    useFeedStore.setState({ muted: { 'grace-eze': true }, blocked: { 'chidi-okafor': true } });
    renderWithIntl(<MutedAndBlocked preview="default" />);
    expect(screen.getByText('Muted 3 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Muted today')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Unmute Tom Walker' }));
    expect(screen.queryByText('Tom Walker')).toBeNull();
    expect(lastToastTitle()).toBe('You unmuted Tom Walker');
    fireEvent.click(screen.getByRole('button', { name: 'Unmute Grace Eze' }));
    expect(useFeedStore.getState().muted['grace-eze']).toBeUndefined();

    fireEvent.click(await screen.findByRole('button', { name: 'Unblock Chidi Okafor' }));
    expect(useFeedStore.getState().blocked['chidi-okafor']).toBeUndefined();
    expect(lastToastTitle()).toBe('You unblocked Chidi Okafor. They aren’t told.');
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

  it('says when the post is gone', () => {
    renderWithIntl(<SharedPostCard postId="nope" />);
    expect(screen.getByText('This post isn’t available any more.')).toBeTruthy();
  });
});
