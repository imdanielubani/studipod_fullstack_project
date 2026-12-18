import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CollectionPage } from '@/features/feed/components/profile/collection-page';
import { ConnectionsPage } from '@/features/feed/components/profile/connections-page';
import { PersonProfilePage } from '@/features/feed/components/profile/person-profile-page';
import {
  collectionHref,
  connectionsHref,
  followersOf,
  followingOf,
  matchesName,
  messageHref,
  profileCollections,
  profileDetails,
  profilePosts,
} from '@/features/feed/components/profile/profile-data';
import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { followStateOf } from '@/features/feed/components/profile/use-profile-actions';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { feedPerson } from '@/features/feed/lib/sample-feed';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    info: (content: unknown) => notifyInfo(content),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/people/chidi-okafor',
}));

const INITIAL_STORE = useFeedStore.getState();

function renderWith(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToastTitle = () =>
  (notifySuccess.mock.calls.at(-1)?.[0] as { title: string } | undefined)?.title;

beforeEach(() => {
  useFeedStore.setState(INITIAL_STORE, true);
  useFeedUi.setState({ overlay: null });
  notifySuccess.mockClear();
  notifyInfo.mockClear();
});

describe('profile data', () => {
  it('reads previews and falls back to none', () => {
    expect(parseProfilePreview('blocked')).toBe('blocked');
    expect(parseProfilePreview(['error', 'loading'])).toBe('error');
    expect(parseProfilePreview('nonsense')).toBe('none');
    expect(parseProfilePreview(undefined)).toBe('none');
  });

  it('gives every person an exam sitting, subjects and a place in the details', () => {
    const marcus = profileDetails(feedPerson('marcus-green'));
    expect(marcus.category).toBe('Technology');
    expect(marcus.sitting.date).toBe('Wed 2 Dec 2026');
    expect(marcus.sitting.time).toBe('passed');
    expect(marcus.sessionMinutes).toBe(45);
    const chidi = profileDetails(feedPerson('chidi-okafor'));
    expect(chidi.followedBy).toEqual(['sarah-kelly', 'rahul-patel', 'ben-turner']);
    expect(chidi.othersYouKnow).toBe(12);
  });

  it('builds collections from posts, and none for someone with no posts', () => {
    expect(profileCollections(feedPerson('grace-eze'))).toEqual([]);
    expect(profilePosts('grace-eze')).toEqual([]);
    const chidi = profileCollections(feedPerson('chidi-okafor'));
    expect(chidi[0]?.id).toBe('reels');
    expect(chidi.map((entry) => entry.title)).toContain('Physics');
    expect(chidi.every((entry) => entry.postIds.length > 0)).toBe(true);
  });

  it('hides deleted posts from a grid', () => {
    const [first] = profilePosts('chidi-okafor');
    expect(first).toBeDefined();
    const left = profilePosts('chidi-okafor', { [first!.id]: true });
    expect(left.some((post) => post.id === first!.id)).toBe(false);
  });

  it('lists partners first among followers and never more than the count', () => {
    const grace = feedPerson('grace-eze');
    const followers = followersOf(grace);
    expect(followers.length).toBeLessThanOrEqual(grace.followerCount);
    expect(followers[0]?.relationship).toBe('partner');
    expect(followers.some((entry) => entry.id === 'me' || entry.id === grace.id)).toBe(false);
    expect(followingOf(grace).length).toBeGreaterThan(0);
    expect(matchesName(feedPerson('sarah-kelly'), ' sar ')).toBe(true);
    expect(matchesName(feedPerson('sarah-kelly'), 'ben')).toBe(false);
  });

  it('links to Messages, collections and the follower pages', () => {
    expect(messageHref('chidi-okafor')).toBe('/messages/chidi');
    expect(messageHref('marcus-green')).toBe('/messages');
    expect(collectionHref('me', 'reels')).toBe('/profile/collections/reels');
    expect(collectionHref('chidi-okafor', 'wins')).toBe('/people/chidi-okafor/collections/wins');
    expect(connectionsHref('chidi-okafor', 'followers')).toBe('/people/chidi-okafor/followers');
  });

  it('works out Following, Follow and Requested', () => {
    const chidi = feedPerson('chidi-okafor');
    const ifeoma = feedPerson('ifeoma-nwosu');
    expect(followStateOf(chidi, {}, {})).toBe('following');
    expect(followStateOf(chidi, {}, { [chidi.id]: true })).toBe('follow');
    expect(followStateOf(ifeoma, {}, {})).toBe('follow');
    expect(followStateOf(ifeoma, { [ifeoma.id]: true }, {})).toBe('requested');
  });
});

describe('someone else’s profile', () => {
  it('shows a partner with Following, Message, Schedule and their posts', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Chidi Okafor' })).toBeTruthy();
    expect(screen.getAllByText('Study partner').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Message' })[0]!.getAttribute('href')).toBe(
      '/messages/chidi',
    );
    expect(screen.getAllByRole('link', { name: /Schedule/ })[0]!.getAttribute('href')).toBe(
      '/sessions/new?with=chidi-okafor',
    );
    const grid = screen.getByRole('list', { name: 'Chidi Okafor’s posts' });
    expect(within(grid).getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('opens the post viewer from a tile', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    const grid = screen.getByRole('list', { name: 'Chidi Okafor’s posts' });
    fireEvent.click(within(grid).getAllByRole('button')[0]!);
    expect(useFeedUi.getState().overlay).toEqual(
      expect.objectContaining({ kind: 'viewer', fromProfile: true }),
    );
  });

  it('unfollows after the confirm, with Undo', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Following Chidi Okafor, options' })[0]!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Unfollow' }));
    expect(screen.getByRole('alertdialog', { name: 'Unfollow Chidi Okafor?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unfollow' }));
    expect(useFeedStore.getState().unfollowed['chidi-okafor']).toBe(true);
    expect(lastToastTitle()).toBe('You unfollowed Chidi Okafor');
    expect(screen.getAllByRole('button', { name: 'Follow Chidi Okafor' }).length).toBeGreaterThan(
      0,
    );
  });

  it('mutes from the More menu', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'More options for Chidi Okafor' })[0]!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mute Chidi Okafor' }));
    expect(useFeedStore.getState().muted['chidi-okafor']).toBe(true);
    expect(lastToastTitle()).toBe('Chidi Okafor muted. Their posts won’t show in your feed.');
  });

  it('opens report and block from the More menu', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    const more = () => screen.getAllByRole('button', { name: 'More options for Chidi Okafor' })[0]!;
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report profile' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'report',
      target: { type: 'profile', id: 'chidi-okafor' },
    });
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block Chidi Okafor' }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'block', personId: 'chidi-okafor' });
  });

  it('sends a partner request with Follow', () => {
    renderWith(<PersonProfilePage personId="ifeoma-nwosu" preview="none" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Follow Ifeoma Nwosu' })[0]!);
    expect(useFeedStore.getState().requested['ifeoma-nwosu']).toBe(true);
    expect(lastToastTitle()).toBe(
      'Request sent. Ifeoma Nwosu will see it in Find partners, under Requests.',
    );
    expect(screen.getAllByText('Requested').length).toBeGreaterThan(0);
  });

  it('says when someone has no posts yet', () => {
    renderWith(<PersonProfilePage personId="grace-eze" preview="none" />);
    expect(screen.getByText('No posts yet')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Collections' })).toBeNull();
  });

  it('shows the About tab', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    fireEvent.click(screen.getByRole('tab', { name: 'About' }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Weak areas')).toBeTruthy();
    expect(within(panel).getByText('You and Chidi')).toBeTruthy();
    expect(within(panel).getByText('Manchester, United Kingdom')).toBeTruthy();
    expect(within(panel).getByRole('link', { name: /Schedule a session/ })).toBeTruthy();
  });

  it('opens Followers and Following in a popup, with search', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="none" />);
    fireEvent.click(screen.getAllByRole('button', { name: '214 followers, see who' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Chidi Okafor' });
    expect(within(dialog).getByText('Sarah Kelly')).toBeTruthy();
    // The design's order: Sarah, Rahul, then Ifeoma before the other partners.
    const names = within(dialog)
      .getAllByRole('listitem')
      .map((item) => item.textContent ?? '');
    expect(names[2]).toContain('Ifeoma Nwosu');
    fireEvent.change(within(dialog).getByPlaceholderText('Search followers'), {
      target: { value: 'zzz' },
    });
    expect(within(dialog).getByText('No one called “zzz” here.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: '180 following' }));
    expect(within(dialog).getByPlaceholderText('Search following')).toBeTruthy();
  });

  it('shows the blocked state and unblocks', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="blocked" />);
    expect(screen.getByText('You blocked Chidi Okafor')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Unblock' })[0]!);
    expect(useFeedStore.getState().blocked['chidi-okafor']).toBeUndefined();
    expect(lastToastTitle()).toBe('You unblocked Chidi Okafor. They aren’t told.');
  });

  it('shows loading, error with Try again, and not available', () => {
    const { unmount } = renderWith(<PersonProfilePage personId="chidi-okafor" preview="loading" />);
    expect(screen.getByRole('status', { name: '' })).toBeTruthy();
    unmount();
    const error = renderWith(<PersonProfilePage personId="chidi-okafor" preview="error" />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading the profile')).toBeTruthy();
    error.unmount();
    renderWith(<PersonProfilePage personId="nobody" preview="none" />);
    expect(screen.getByText('This profile isn’t available')).toBeTruthy();
  });

  it('confirms a sent report from the preview', () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" preview="report-sent" />);
    expect(lastToastTitle()).toBe('Report sent. Thanks for keeping StudiPod safe.');
  });
});

describe('collections and follower pages', () => {
  it('shows a collection and its empty state', () => {
    const { unmount } = renderWith(
      <CollectionPage personId="chidi-okafor" collectionId="physics" preview="none" />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Physics' })).toBeTruthy();
    expect(screen.getByText(/by Chidi Okafor/)).toBeTruthy();
    unmount();
    renderWith(<CollectionPage personId="chidi-okafor" collectionId="physics" preview="empty" />);
    expect(screen.getByText('Nothing in this collection yet')).toBeTruthy();
  });

  it('shows the follower page and its empty state', () => {
    const { unmount } = renderWith(
      <ConnectionsPage personId="chidi-okafor" list="followers" preview="none" />,
    );
    expect(screen.getByText('Sarah Kelly')).toBeTruthy();
    unmount();
    renderWith(<ConnectionsPage personId="chidi-okafor" list="following" preview="no-following" />);
    expect(screen.getByText('Not following anyone yet')).toBeTruthy();
  });
});
