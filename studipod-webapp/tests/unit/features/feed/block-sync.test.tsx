import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type * as PartnersApiModule from '@/features/matching/api';

// Blocks live in Find partners (/v1/partners); the Feed follows them without a reload.
const partners = { block: vi.fn(), unblock: vi.fn(), report: vi.fn(), listBlocks: vi.fn() };

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return { ...actual, isFeedLive: () => true, feedSource: () => 'http' };
});

vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  return { ...actual, loadPartnersApi: async () => partners };
});

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

const { useBlockUser, useBlockedUsers, useReportUser, useUnblockUser } =
  await import('@/features/matching/hooks/use-partners');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, invalidate, wrapper };
}

const feedRefreshed = (invalidate: ReturnType<typeof setup>['invalidate']) =>
  invalidate.mock.calls.some(([filters]) => JSON.stringify(filters?.queryKey) === '["feed"]');

beforeEach(() => {
  Object.values(partners).forEach((mock) => mock.mockReset());
  partners.block.mockResolvedValue(undefined);
  partners.unblock.mockResolvedValue(undefined);
  partners.report.mockResolvedValue(undefined);
  partners.listBlocks.mockResolvedValue([]);
  useFeedStore.setState({ blocked: {} });
});

describe('blocks made outside the Feed', () => {
  it('unblocking in Settings brings their posts back in the Feed at once', async () => {
    useFeedStore.setState({ blocked: { 'p-chidi': true } });
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useUnblockUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync('p-chidi');
    });

    expect(partners.unblock).toHaveBeenCalledWith('p-chidi');
    expect(useFeedStore.getState().blocked['p-chidi']).toBeFalsy();
    expect(feedRefreshed(invalidate)).toBe(true);
  });

  it('keeps them hidden when the unblock fails', async () => {
    useFeedStore.setState({ blocked: { 'p-chidi': true } });
    partners.unblock.mockRejectedValue(new Error('offline'));
    const { wrapper } = setup();
    const { result } = renderHook(() => useUnblockUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync('p-chidi').catch(() => undefined);
    });

    expect(useFeedStore.getState().blocked['p-chidi']).toBe(true);
  });

  it('blocking in Find partners hides them in the Feed', async () => {
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useBlockUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ userId: 'p-grace', source: 'profile' });
    });

    expect(useFeedStore.getState().blocked['p-grace']).toBe(true);
    expect(feedRefreshed(invalidate)).toBe(true);
  });

  it('a report that also blocks hides them in the Feed', async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useReportUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ userId: 'p-tunde', reason: 'spam', alsoBlock: true });
    });

    expect(useFeedStore.getState().blocked['p-tunde']).toBe(true);
  });
});

describe('blocks made in the Feed', () => {
  it('refresh the Settings list of blocked people once saved', async () => {
    const { invalidate, wrapper } = setup();
    renderHook(() => useBlockedUsers(), { wrapper });
    await waitFor(() => expect(partners.listBlocks).toHaveBeenCalledTimes(1));

    act(() => useFeedStore.getState().unblock('p-chidi'));

    await waitFor(() => expect(partners.unblock).toHaveBeenCalledWith('p-chidi'));
    await waitFor(() =>
      expect(
        invalidate.mock.calls.some(
          ([filters]) => JSON.stringify(filters?.queryKey) === '["partners","blocks"]',
        ),
      ).toBe(true),
    );
  });
});
