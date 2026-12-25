import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as ApiModule from './index';
import type { SupportApi, SupportSummary } from './contract';
import { createMockSupportApi } from '@tests/fixtures/support-management/mock-support-api';
import { supportKeys } from './queries';
import { useLiveSupportSummary } from './use-live-support-summary';

let api: SupportApi;
vi.mock('./index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadSupportApi: () => Promise.resolve(api),
}));

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  api = createMockSupportApi({ latencyMs: 0 });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('useLiveSupportSummary', () => {
  it('starts from the summary and follows support:summary at once', async () => {
    const { result } = renderHook(() => useLiveSupportSummary(true), { wrapper });
    const seeded = (await api.getSummary()).waitingFirstReply;
    await waitFor(() => expect(result.current).toBe(seeded));

    // The server's summary after the change, which the reload fetches.
    const after = { ...(await api.getSummary()), waitingFirstReply: 7 };
    const getSummary = vi.spyOn(api, 'getSummary').mockResolvedValue(after);
    act(() => {
      emitAdminEvent('support:summary', { waitingFirstReply: 7 });
    });
    await waitFor(() => expect(result.current).toBe(7));
    expect(client.getQueryData<SupportSummary>(supportKeys.summary())?.waitingFirstReply).toBe(7);
    await waitFor(() => expect(getSummary).toHaveBeenCalled());
  });

  it('reloads the ticket lists when the count changes', async () => {
    const { result } = renderHook(() => useLiveSupportSummary(true), { wrapper });
    await waitFor(() => expect(client.getQueryData(supportKeys.summary())).toBeDefined());
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => {
      emitAdminEvent('support:summary', { waitingFirstReply: 0 });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: supportKeys.lists() });
    expect(result.current).toBeGreaterThanOrEqual(0);
  });

  it('shows nothing and ignores the socket without tickets.view', async () => {
    const { result } = renderHook(() => useLiveSupportSummary(false), { wrapper });
    act(() => {
      emitAdminEvent('support:summary', { waitingFirstReply: 5 });
    });
    expect(result.current).toBe(0);
    expect(client.getQueryData(supportKeys.summary())).toBeUndefined();
  });

  it('ignores a payload that does not match', () => {
    expect(emitAdminEvent('support:summary', { waiting: 4 })).toBe(false);
  });
});
