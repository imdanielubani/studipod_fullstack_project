import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as ApiModule from './index';
import type { FeedApi } from './contract';
import { createMockFeedApi } from '@tests/fixtures/feed-moderation/mock-feed-api';
import { feedKeys, useFeedWaitingCount } from './queries';

let api: FeedApi;
vi.mock('./index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadFeedApi: () => Promise.resolve(api),
}));

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  api = createMockFeedApi({ latencyMs: 0 });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('useFeedWaitingCount', () => {
  it('starts from the summary and follows feed:summary at once', async () => {
    const { result } = renderHook(() => useFeedWaitingCount(true), { wrapper });
    const seeded = (await api.getSummary()).waiting;
    await waitFor(() => expect(result.current).toBe(seeded));

    act(() => {
      emitAdminEvent('feed:summary', { waiting: seeded + 3 });
    });
    await waitFor(() => expect(result.current).toBe(seeded + 3));
    expect(client.getQueryData(feedKeys.summary())).toEqual({ waiting: seeded + 3 });
  });

  it('reloads the Feed screens but not the count it was just given', async () => {
    renderHook(() => useFeedWaitingCount(true), { wrapper });
    await waitFor(() => expect(client.getQueryData(feedKeys.summary())).toBeDefined());
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => {
      emitAdminEvent('feed:summary', { waiting: 0 });
    });
    expect(invalidate).toHaveBeenCalledTimes(1);
    const [filters] = invalidate.mock.calls[0] ?? [];
    expect(filters?.queryKey).toEqual(feedKeys.all);
    const predicate = filters?.predicate as (query: { queryKey: readonly unknown[] }) => boolean;
    expect(predicate({ queryKey: feedKeys.summary() })).toBe(false);
    expect(predicate({ queryKey: feedKeys.filters() })).toBe(true);
  });

  it('shows nothing and ignores the socket without feed.view', () => {
    const { result } = renderHook(() => useFeedWaitingCount(false), { wrapper });
    act(() => {
      emitAdminEvent('feed:summary', { waiting: 5 });
    });
    expect(result.current).toBe(0);
    expect(client.getQueryData(feedKeys.summary())).toBeUndefined();
  });
});
