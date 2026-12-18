import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiPerson, ApiPost, ApiProfile, FeedApi } from '@/features/feed/api';
import type * as PartnersApiModule from '@/features/matching/api';
import type { CandidateCard } from '@/features/matching/api';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

// Profiles with the API: every Feed and Find partners call goes to these fakes.
const api = {
  profile: vi.fn(),
  personPosts: vi.fn(),
  connections: vi.fn(),
  mutes: vi.fn(),
  saved: vi.fn(),
};
const partners = {
  profile: vi.fn(),
  listBlocks: vi.fn(),
  discover: vi.fn(),
};
const replace = vi.fn();

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => true,
    feedSource: () => 'http',
    getFeedApi: () => api as unknown as FeedApi,
  };
});

vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  return { ...actual, loadPartnersApi: async () => partners };
});

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/people/p-chidi',
}));

const { PersonProfilePage } =
  await import('@/features/feed/components/profile/person-profile-page');
const { ConnectionsPage } = await import('@/features/feed/components/profile/connections-page');
const { MutedAndBlocked } =
  await import('@/features/settings/components/sections/muted-and-blocked');
const { cardToPerson, useLivePeopleSearch } =
  await import('@/features/feed/components/people/use-live-people');
const { useLiveSaved } = await import('@/features/feed/components/profile/use-live-profile');
const { useFeedCache } = await import('@/features/feed/lib/feed-cache');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');

function person(id: string, fullName: string, overrides: Partial<ApiPerson> = {}): ApiPerson {
  const [first = '', last = ''] = fullName.split(' ');
  return {
    id,
    fullName,
    initials: `${first[0] ?? ''}${last[0] ?? ''}`,
    avatarUrl: null,
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    relationship: 'partner',
    ...overrides,
  };
}

const CHIDI = person('p-chidi', 'Chidi Okafor');

function profile(overrides: Partial<ApiProfile> = {}): ApiProfile {
  return {
    person: CHIDI,
    postCount: 12,
    followerCount: 34,
    followingCount: 5,
    hasUnseenReel: false,
    isMuted: false,
    isUnfollowed: false,
    followedBy: [person('p-grace', 'Grace Eze')],
    followedByCount: 3,
    joinedAt: '2026-10-04T09:00:00.000Z',
    ...overrides,
  };
}

function post(id: string, overrides: Partial<ApiPost> = {}): ApiPost {
  return {
    id,
    kind: 'post',
    author: CHIDI,
    caption: `Caption ${id}`,
    media: [
      {
        id: `${id}-m`,
        kind: 'photo',
        url: `https://cdn.example.test/${id}.jpg`,
        posterUrl: null,
        alt: `Photo ${id}`,
        width: 800,
        height: 1000,
        durationSeconds: null,
      },
    ],
    video: null,
    aspect: '4:5',
    audience: 'exam',
    exams: [],
    postedAt: new Date().toISOString(),
    likeCount: 2,
    isLiked: false,
    likedBy: null,
    commentCount: 1,
    shareCount: 0,
    isSaved: false,
    isEdited: false,
    commentsOff: false,
    isSeen: true,
    status: 'live',
    moderation: null,
    previewComments: [],
    ...overrides,
  };
}

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

function renderWith(ui: ReactNode) {
  return render(<Providers>{ui}</Providers>);
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  Object.values(partners).forEach((mock) => mock.mockReset());
  replace.mockReset();
  useFeedCache.getState().clear();
  useFeedStore.setState({ muted: {}, blocked: {}, saved: {}, unfollowed: {}, requested: {} });
});

describe('a profile with the API', () => {
  it('shows the header from the profile and the grid a page at a time', async () => {
    api.profile.mockResolvedValue(profile());
    api.personPosts
      .mockResolvedValueOnce({ items: [post('a1'), post('a2')], nextCursor: 'next' })
      .mockResolvedValueOnce({ items: [post('a3')], nextCursor: null });

    renderWith(<PersonProfilePage personId="p-chidi" preview="none" />);

    expect(await screen.findAllByRole('heading', { name: 'Chidi Okafor' })).not.toHaveLength(0);
    expect(api.profile).toHaveBeenCalledWith('p-chidi');
    expect(screen.getAllByText('34').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Followed by Grace Eze and 2 others/).length).toBeGreaterThan(0);

    const grid = await screen.findByRole('list', { name: 'Chidi Okafor’s posts' });
    expect(within(grid).getAllByRole('button')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(within(grid).getAllByRole('button')).toHaveLength(3));
    expect(api.personPosts).toHaveBeenLastCalledWith('p-chidi', 'next');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('says the profile isn’t available when the API has no such person', async () => {
    api.profile.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' }),
    );
    api.personPosts.mockResolvedValue({ items: [], nextCursor: null });

    renderWith(<PersonProfilePage personId="p-gone" preview="none" />);

    expect(await screen.findByText('This profile isn’t available')).toBeTruthy();
  });

  it('offers Try again when the profile fails to load', async () => {
    api.profile
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', message: 'Offline' }))
      .mockResolvedValueOnce(profile());
    api.personPosts.mockResolvedValue({ items: [], nextCursor: null });

    renderWith(<PersonProfilePage personId="p-chidi" preview="none" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('heading', { name: 'Chidi Okafor' })).not.toHaveLength(0);
  });

  it('shows the About tab from their Find partners profile', async () => {
    api.profile.mockResolvedValue(profile());
    api.personPosts.mockResolvedValue({ items: [], nextCursor: null });
    partners.profile.mockResolvedValue({
      about: '',
      subjects: ['Pharmacology'],
      weakAreas: ['Physics'],
      exam: { id: 'frca', name: 'Final FRCA', date: 'Sep 2027' },
      languages: ['English'],
      memberSince: '2026-03-02T10:00:00.000Z',
      connectedSince: '2026-05-04T10:00:00.000Z',
      profession: 'Medical doctor',
      educationLevel: 'Postgraduate',
      city: 'Leeds',
      countryLabel: 'United Kingdom',
    });

    renderWith(<PersonProfilePage personId="p-chidi" preview="none" />);
    fireEvent.click(await screen.findByRole('tab', { name: /About/ }));

    expect(await screen.findByText('Pharmacology')).toBeTruthy();
    expect(partners.profile).toHaveBeenCalledWith('p-chidi');
    expect(screen.getByText('Physics')).toBeTruthy();
    expect(screen.getByText('Leeds, United Kingdom')).toBeTruthy();
  });
});

describe('followers with the API', () => {
  it('loads the list 20 at a time behind Show more', async () => {
    api.profile.mockResolvedValue(profile({ followerCount: 21 }));
    const people = Array.from({ length: 21 }, (_, index) =>
      person(`f-${index}`, `Follower Number${index}`, { relationship: 'none' }),
    );
    api.connections.mockImplementation(async (_id: string, _kind: string, page = 1) => ({
      items: page === 1 ? people.slice(0, 20) : people.slice(20),
      total: 21,
      page,
      pageSize: 20,
    }));

    renderWith(<ConnectionsPage personId="p-chidi" list="followers" preview="none" />);

    expect(await screen.findByText('Follower Number0')).toBeTruthy();
    expect(screen.queryByText('Follower Number6')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Follower Number19')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Follower Number20')).toBeTruthy();
    expect(api.connections).toHaveBeenLastCalledWith('p-chidi', 'followers', 2);
  });
});

describe('muted people with the API', () => {
  it('lists everyone muted, with the day, and leaves out anyone unmuted', async () => {
    partners.listBlocks.mockResolvedValue([]);
    api.mutes.mockResolvedValue({
      items: [{ ...person('p-ben', 'Ben Turner'), mutedAt: '2026-11-03T10:00:00.000Z' }],
    });

    renderWith(<MutedAndBlocked preview="default" />);

    expect(await screen.findByText('Ben Turner')).toBeTruthy();
    expect(screen.getByText('Muted 3 Nov 2026')).toBeTruthy();
  });
});

describe('suggestions with the API', () => {
  it('turns a Discover card into a Feed person', () => {
    const card = {
      id: 'p-rahul',
      name: 'Rahul Patel',
      initials: 'RP',
      photoUrl: 'https://cdn.example.test/rahul.jpg',
      profession: 'Pharmacist',
      city: 'Lagos',
      countryLabel: 'Nigeria',
      joinedAt: '2026-10-14T18:30:00.000Z',
      examName: 'Final FRCA',
      theirExamName: 'Primary FRCA',
      reasons: [{ kind: 'check', text: 'Also preparing for Final FRCA' }],
      relation: 'received',
    } as unknown as CandidateCard;

    expect(cardToPerson(card)).toMatchObject({
      id: 'p-rahul',
      name: 'Rahul Patel',
      exam: 'Primary FRCA',
      location: 'Lagos',
      country: 'Nigeria',
      joined: '2026-10-14',
      relationship: 'requested',
      reason: 'Also preparing for Final FRCA',
      photoUrl: 'https://cdn.example.test/rahul.jpg',
    });
    expect(cardToPerson({ ...card, relation: 'connected' }).relationship).toBe('partner');
  });
});

describe('your Saved with the API', () => {
  it('lists saved posts and drops one as soon as you unsave it', async () => {
    api.saved.mockResolvedValue({
      items: [post('s1', { isSaved: true }), post('s2', { isSaved: true })],
      nextCursor: null,
    });

    const { result } = renderHook(() => useLiveSaved(true), { wrapper: Providers });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => useFeedStore.setState({ saved: { s2: true } }));
    expect(result.current.items.map((item) => item.kind === 'post' && item.post.id)).toEqual([
      's2',
    ]);
  });
});

describe('people search with the API', () => {
  it('finds people through Discover and posts already loaded', async () => {
    partners.discover.mockResolvedValue({
      total: 1,
      facets: null,
      items: [
        {
          id: 'p-grace',
          name: 'Grace Eze',
          initials: 'GE',
          photoUrl: null,
          profession: 'Medical doctor',
          city: 'Leeds',
          countryLabel: 'United Kingdom',
          joinedAt: '2026-10-14T18:30:00.000Z',
          examName: 'Final FRCA',
          theirExamName: 'Final FRCA',
          reasons: [],
          relation: 'none',
        },
      ],
    });
    useFeedCache.getState().remember({
      posts: [
        {
          id: 'loaded',
          authorId: 'p-chidi',
          caption: 'Grace and I ran a mock oral',
        } as never,
      ],
    });

    const { result } = renderHook(() => useLivePeopleSearch('grace', true), {
      wrapper: Providers,
    });

    await waitFor(() => expect(result.current.people.map((p) => p.name)).toEqual(['Grace Eze']));
    expect(partners.discover).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'grace', offset: 0 }),
    );
    expect(result.current.posts.map((p) => p.id)).toEqual(['loaded']);
  });
});
