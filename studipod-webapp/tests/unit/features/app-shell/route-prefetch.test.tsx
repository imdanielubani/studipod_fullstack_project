import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApi from '@/features/feed/api';
import type * as SessionsApi from '@/features/sessions/api';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { usePrefetchOnIntent } from '@/features/app-shell/hooks/use-prefetch-on-intent';
import { matchRoute, prefetchRouteData } from '@/features/app-shell/lib/route-prefetch';
import { homeSummaryOptions } from '@/features/dashboard/hooks/use-home';
import { commentsOptions, homeFeedOptions } from '@/features/feed/hooks/use-feed-queries';
import { groupOptions } from '@/features/groups/hooks/use-groups';
import { useGroupPrefetch } from '@/features/groups/hooks/use-groups-prefetch';
import { ActionsMenu } from '@/features/matching/components/my-partners/partner-actions-menu';
import {
  candidateProfileOptions,
  partnersListOptions,
} from '@/features/matching/hooks/use-partners';
import { usePartnersListPrefetch } from '@/features/matching/hooks/use-partners-prefetch';
import { ActionMenu } from '@/features/messaging/components/action-menu';
import { messages as appMessages } from '@/i18n/messages';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { conversationsOptions, threadOptions } from '@/features/messaging/hooks/use-messages';
import { sessionsOverviewOptions } from '@/features/sessions/hooks/use-sessions';

type SessionsApiModule = typeof SessionsApi;
type FeedApiModule = typeof FeedApi;

const source = vi.hoisted(() => ({ sessions: 'http', isFeedLive: true }));

vi.mock('@/features/sessions/api', async (original) => ({
  ...(await original<SessionsApiModule>()),
  sessionsSource: () => source.sessions,
}));

vi.mock('@/features/feed/api', async (original) => ({
  ...(await original<FeedApiModule>()),
  isFeedLive: () => source.isFeedLive,
}));

/** A query client that records what was prefetched and fetches nothing. */
function recordingClient() {
  const queryClient = new QueryClient();
  const keys: unknown[] = [];
  vi.spyOn(queryClient, 'prefetchQuery').mockImplementation(async (options) => {
    keys.push(options.queryKey);
  });
  vi.spyOn(queryClient, 'prefetchInfiniteQuery').mockImplementation(async (options) => {
    keys.push(options.queryKey);
  });
  return { queryClient, keys };
}

beforeEach(() => {
  source.sessions = 'http';
  source.isFeedLive = true;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('matchRoute', () => {
  it('matches a fixed path and reads named segments', () => {
    expect(matchRoute('/feed', '/feed')).toEqual({});
    expect(matchRoute('/groups/:groupId', '/groups/g-1')).toEqual({ groupId: 'g-1' });
    expect(matchRoute('/people/:personId', '/people/Ada%20Obi')).toEqual({ personId: 'Ada Obi' });
  });

  it('returns null for other pages and badly encoded segments', () => {
    expect(matchRoute('/feed', '/feed/reels')).toBeNull();
    expect(matchRoute('/groups/:groupId', '/groups')).toBeNull();
    expect(matchRoute('/groups/:groupId', '/messages/g-1')).toBeNull();
    expect(matchRoute('/groups/:groupId', '/groups/%E0%A4%A')).toBeNull();
  });
});

describe('prefetchRouteData', () => {
  it("starts the page's own queries with the keys the page uses", () => {
    const { queryClient, keys } = recordingClient();

    expect(prefetchRouteData(queryClient, '/sessions?tab=past#top')).toBe(true);
    expect(prefetchRouteData(queryClient, '/settings')).toBe(true);
    expect(prefetchRouteData(queryClient, '/groups/g-7')).toBe(true);

    expect(keys).toEqual([
      sessionsOverviewOptions().queryKey,
      homeSummaryOptions().queryKey,
      groupOptions('g-7').queryKey,
    ]);
  });

  it('loads the conversation lists and the thread for a conversation', () => {
    const { queryClient, keys } = recordingClient();

    prefetchRouteData(queryClient, '/messages/c-3');

    expect(keys).toContainEqual(conversationsOptions('all').queryKey);
    expect(keys).toContainEqual(threadOptions('c-3').queryKey);
  });

  it('loads Feed pages only while the Feed is live', () => {
    const { queryClient, keys } = recordingClient();

    prefetchRouteData(queryClient, '/feed');
    expect(keys).toContainEqual(homeFeedOptions().queryKey);

    keys.length = 0;
    source.isFeedLive = false;
    prefetchRouteData(queryClient, '/feed');
    prefetchRouteData(queryClient, '/feed/posts/p-1');
    expect(keys).toEqual([]);
  });

  it("loads a post's comments", () => {
    const { queryClient, keys } = recordingClient();

    prefetchRouteData(queryClient, '/feed/posts/p-1');

    expect(keys).toContainEqual(commentsOptions('p-1').queryKey);
  });

  it('does nothing in sample mode, for other sites or for pages with nothing to load', () => {
    const { queryClient, keys } = recordingClient();

    expect(prefetchRouteData(queryClient, 'https://example.com/home')).toBe(false);
    expect(prefetchRouteData(queryClient, '//example.com/home')).toBe(false);
    expect(prefetchRouteData(queryClient, '/help')).toBe(false);
    source.sessions = 'sample';
    expect(prefetchRouteData(queryClient, '/home')).toBe(false);
    expect(keys).toEqual([]);
  });
});

function IntentButton({
  href,
  router,
}: {
  href: string;
  router: { prefetch: (href: string) => void };
}) {
  const intent = usePrefetchOnIntent(href, router);
  return (
    <button type="button" {...intent}>
      Open
    </button>
  );
}

describe('prefetch on intent', () => {
  it('prefetches the route and its data on finger down, hover and focus', () => {
    const { queryClient, keys } = recordingClient();
    const router = { prefetch: vi.fn() };
    render(
      <QueryClientProvider client={queryClient}>
        <IntentButton href="/sessions" router={router} />
      </QueryClientProvider>,
    );
    const button = screen.getByRole('button', { name: 'Open' });

    fireEvent.pointerDown(button);
    fireEvent.pointerEnter(button);
    fireEvent.focus(button);

    expect(router.prefetch).toHaveBeenCalledTimes(3);
    expect(router.prefetch).toHaveBeenCalledWith('/sessions');
    expect(keys).toHaveLength(3);
  });

  it('does nothing without a query client', () => {
    const router = { prefetch: vi.fn() };
    render(<IntentButton href="/sessions" router={router} />);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open' }));

    expect(router.prefetch).not.toHaveBeenCalled();
  });

  it("keeps a link's own handlers and adds the prefetch", () => {
    const { queryClient, keys } = recordingClient();
    const onFocus = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <PrefetchLink href="/groups/g-2" onFocus={onFocus}>
          Group
        </PrefetchLink>
      </QueryClientProvider>,
    );
    const link = screen.getByRole('link', { name: 'Group' });

    fireEvent.focus(link);

    expect(link.getAttribute('href')).toBe('/groups/g-2');
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(keys).toEqual([groupOptions('g-2').queryKey]);
  });
});

function GroupInfoButton({ groupId }: { groupId: string | null }) {
  const intent = useGroupPrefetch(groupId);
  return (
    <button type="button" {...intent}>
      Group info
    </button>
  );
}

function InviteButton() {
  const intent = usePartnersListPrefetch();
  return (
    <button type="button" {...intent}>
      Invite
    </button>
  );
}

function withProviders(queryClient: QueryClient, ui: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={appMessages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

describe('popups that load on intent', () => {
  it('loads the group for Group info, with the key the popup reads', () => {
    const { queryClient, keys } = recordingClient();
    render(withProviders(queryClient, <GroupInfoButton groupId="g-9" />));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Group info' }));
    expect(keys).toEqual([groupOptions('g-9').queryKey]);
  });

  it('loads nothing for a sample group chat or in sample mode', () => {
    const { queryClient, keys } = recordingClient();
    const view = render(withProviders(queryClient, <GroupInfoButton groupId={null} />));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Group info' }));
    view.unmount();
    source.sessions = 'sample';
    render(withProviders(queryClient, <GroupInfoButton groupId="g-9" />));
    fireEvent.focus(screen.getByRole('button', { name: 'Group info' }));
    expect(keys).toEqual([]);
  });

  it('loads your partners for Invite partners', () => {
    const { queryClient, keys } = recordingClient();
    render(withProviders(queryClient, <InviteButton />));
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Invite' }));
    expect(keys).toEqual([partnersListOptions().queryKey]);
  });

  it('starts a conversation menu item’s load on touch, hover or focus', () => {
    const { queryClient, keys } = recordingClient();
    const intent = vi.fn();
    render(
      withProviders(
        queryClient,
        <ActionMenu
          label="Conversation options"
          title="Final FRCA group"
          items={[
            {
              id: 'groupInfo',
              label: 'Group info',
              icon: 'info',
              intent: { onPointerEnter: intent, onPointerDown: intent, onFocus: intent },
            },
            { id: 'mute', label: 'Mute', icon: 'bell' },
          ]}
          onSelect={vi.fn()}
        />,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Conversation options' }));
    // The menu focuses its first item as it opens: that is intent too.
    expect(intent).toHaveBeenCalled();
    intent.mockClear();
    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: 'Mute' }));
    expect(intent).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Group info' }));
    expect(intent).toHaveBeenCalledTimes(1);
    expect(keys).toEqual([]);
  });

  it('loads the profile from View profile in My partners and Requests menus only', () => {
    const { queryClient, keys } = recordingClient();
    render(
      withProviders(
        queryClient,
        <ActionsMenu
          items={[
            { action: 'withdraw', icon: 'x' },
            { action: 'viewProfile', icon: 'user' },
          ]}
          title="Ben Turner"
          label="Actions for Ben Turner"
          labelOf={(action) => (action === 'viewProfile' ? 'View profile' : 'Withdraw')}
          onAction={vi.fn()}
          profileId="u-ben"
        />,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ben Turner' }));
    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: 'Withdraw' }));
    expect(keys).toEqual([]);
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'View profile' }));
    expect(keys).toEqual([candidateProfileOptions('u-ben').queryKey]);
  });
});
