import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as ApiModule from './index';
import { createMockModerationApi } from '@tests/fixtures/moderation-management/mock-moderation-api';
import { useLiveOpenReports } from './use-live-open-reports';

const api = createMockModerationApi({ latencyMs: 0 });
vi.mock('./index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadModerationApi: () => Promise.resolve(api),
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useLiveOpenReports', () => {
  it('updates the open count as soon as the socket reports it', async () => {
    const { result } = renderHook(() => useLiveOpenReports(true), { wrapper });
    await waitFor(() => expect(result.current).toBeGreaterThan(0));
    act(() => {
      emitAdminEvent('moderation:summary', { open: 42 });
    });
    await waitFor(() => expect(result.current).toBe(42));
  });

  it('shows nothing without moderation access', () => {
    const { result } = renderHook(() => useLiveOpenReports(false), { wrapper });
    act(() => {
      emitAdminEvent('moderation:summary', { open: 7 });
    });
    expect(result.current).toBe(0);
  });
});
