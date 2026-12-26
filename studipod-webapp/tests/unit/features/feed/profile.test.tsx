import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PersonProfilePage } from '@/features/feed/components/profile/person-profile-page';
import { collectionHref, connectionsHref } from '@/features/feed/components/profile/profile-links';
import { followStateOf } from '@/features/feed/components/profile/use-profile-actions';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { feedPerson, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';
import { createFixtureFeedApi } from '../../../support/mocks/feed/fixture-feed-api';
import { createMockPartnersApi } from '../../../support/mocks/matching/mock-partners-api';
import { messages } from '@/i18n/messages';

// Profiles and posts come from the Feed API fake; About and blocks from Find partners' mock.
const feed = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/feed/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isFeedLive: () => true,
  feedSource: () => 'http',
  getFeedApi: () => feed.api,
}));
const partners = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partners.api),
}));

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
  seedSampleFeed();
  feed.api = createFixtureFeedApi();
  partners.api = createMockPartnersApi({ latencyMs: 0, preview: () => 'default' });
  useFeedStore.setState(INITIAL_STORE, true);
  useFeedUi.setState({ overlay: null });
  notifySuccess.mockClear();
  notifyInfo.mockClear();
});

describe('profile links and follow state', () => {
  it('links to collections and the follower pages', () => {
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
  it('shows a partner with Following, Message, Schedule and their posts', async () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Chidi Okafor' })).toBeTruthy();
    expect((await screen.findAllByText('Study partner')).length).toBeGreaterThan(0);
    // Message starts (or opens) the chat with them.
    expect((await screen.findAllByRole('button', { name: 'Message' })).length).toBeGreaterThan(0);
    expect(
      (await screen.findAllByRole('link', { name: /Schedule/ }))[0]!.getAttribute('href'),
    ).toBe('/sessions/new?with=chidi-okafor');
    const grid = await screen.findByRole('list', { name: 'Chidi Okafor’s posts' });
    expect((await within(grid).findAllByRole('listitem')).length).toBeGreaterThan(0);
  });

  it('opens the post viewer from a tile', async () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    const grid = await screen.findByRole('list', { name: 'Chidi Okafor’s posts' });
    fireEvent.click((await within(grid).findAllByRole('button'))[0]!);
    expect(useFeedUi.getState().overlay).toEqual(
      expect.objectContaining({ kind: 'viewer', fromProfile: true }),
    );
  });

  it('unfollows after the confirm, with Undo', async () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Following Chidi Okafor, options' }))[0]!,
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unfollow' }));
    expect(await screen.findByRole('alertdialog', { name: 'Unfollow Chidi Okafor?' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Unfollow' }));
    expect(useFeedStore.getState().unfollowed['chidi-okafor']).toBe(true);
    expect(lastToastTitle()).toBe('You unfollowed Chidi Okafor');
    expect(
      (await screen.findAllByRole('button', { name: 'Follow Chidi Okafor' })).length,
    ).toBeGreaterThan(0);
  });

  it('mutes from the More menu', async () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'More options for Chidi Okafor' }))[0]!,
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mute Chidi Okafor' }));
    expect(useFeedStore.getState().muted['chidi-okafor']).toBe(true);
    expect(lastToastTitle()).toBe('Chidi Okafor muted. Their posts won’t show in your feed.');
  });

  it('opens report and block from the More menu', async () => {
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    const more = async () =>
      (await screen.findAllByRole('button', { name: 'More options for Chidi Okafor' }))[0]!;
    fireEvent.click(await more());
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Report profile' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'report',
      target: { type: 'profile', id: 'chidi-okafor' },
    });
    fireEvent.click(await more());
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Block Chidi Okafor' }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'block', personId: 'chidi-okafor' });
  });

  it('sends a partner request with Follow', async () => {
    renderWith(<PersonProfilePage personId="ifeoma-nwosu" />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Follow Ifeoma Nwosu' }))[0]!);
    expect(useFeedStore.getState().requested['ifeoma-nwosu']).toBe(true);
    expect(lastToastTitle()).toBe(
      'Request sent. Ifeoma Nwosu will see it in Find partners, under Requests.',
    );
    expect((await screen.findAllByText('Requested')).length).toBeGreaterThan(0);
  });

  it('says when someone has no posts yet', async () => {
    renderWith(<PersonProfilePage personId="grace-eze" />);
    expect(await screen.findByText('No posts yet')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Collections' })).toBeNull();
  });

  it('shows the blocked state and unblocks', async () => {
    useFeedStore.setState({ blocked: { 'chidi-okafor': true } });
    renderWith(<PersonProfilePage personId="chidi-okafor" />);
    expect(await screen.findByText('You blocked Chidi Okafor')).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Unblock' }))[0]!);
    expect(useFeedStore.getState().blocked['chidi-okafor']).toBeUndefined();
    expect(lastToastTitle()).toBe('You unblocked Chidi Okafor. They aren’t told.');
  });

  it('shows loading, error with Try again, and not available', async () => {
    const api = feed.api as ReturnType<typeof createFixtureFeedApi>;
    api.profile.mockImplementationOnce(() => new Promise(() => undefined));
    const { unmount } = renderWith(<PersonProfilePage personId="chidi-okafor" />);
    expect(screen.getByRole('status', { name: '' })).toBeTruthy();
    unmount();
    api.profile.mockRejectedValueOnce(new Error('offline'));
    const error = renderWith(<PersonProfilePage personId="chidi-okafor" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }, { timeout: 5000 }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Chidi Okafor' })).toBeTruthy();
    error.unmount();
    renderWith(<PersonProfilePage personId="nobody" />);
    expect(await screen.findByText('This profile isn’t available')).toBeTruthy();
  });
});
