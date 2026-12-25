import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as ApiModule from './index';
import type { GroupsApi } from './contract';
import { createMockGroupsApi } from '@tests/fixtures/group-management/mock-groups-api';
import { groupsKeys } from './queries';
import { useLiveGroupReports } from './use-live-group-reports';

let api: GroupsApi;
vi.mock('./index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadGroupsApi: () => Promise.resolve(api),
}));

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  api = createMockGroupsApi({ latencyMs: 0 });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('useLiveGroupReports', () => {
  it('starts from the summary and follows the socket at once', async () => {
    const { result } = renderHook(() => useLiveGroupReports(true), { wrapper });
    const seeded = (await api.getSummary()).openReports;
    await waitFor(() => expect(result.current).toBe(seeded));

    act(() => {
      emitAdminEvent('groups:summary', { openReports: 9 });
    });
    await waitFor(() => expect(result.current).toBe(9));
    expect(client.getQueryData(groupsKeys.summary())).toEqual({ openReports: 9 });
  });

  it('refreshes the group lists when the count changes', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    renderHook(() => useLiveGroupReports(true), { wrapper });
    act(() => {
      emitAdminEvent('groups:summary', { openReports: 0 });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: groupsKeys.lists() });
  });

  it('ignores a payload that does not match', async () => {
    const { result } = renderHook(() => useLiveGroupReports(true), { wrapper });
    const seeded = (await api.getSummary()).openReports;
    await waitFor(() => expect(result.current).toBe(seeded));
    act(() => {
      expect(emitAdminEvent('groups:summary', { open: 4 })).toBe(false);
    });
    expect(result.current).toBe(seeded);
  });

  it('shows nothing and asks for nothing without groups access', () => {
    const summary = vi.spyOn(api, 'getSummary');
    const { result } = renderHook(() => useLiveGroupReports(false), { wrapper });
    act(() => {
      emitAdminEvent('groups:summary', { openReports: 7 });
    });
    expect(result.current).toBe(0);
    expect(summary).not.toHaveBeenCalled();
  });
});
