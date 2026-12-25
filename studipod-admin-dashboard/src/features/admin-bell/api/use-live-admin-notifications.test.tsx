import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as BellModule from './index';
import type { BellNotice } from './contract';
import { createMockAdminBellApi } from '@tests/fixtures/admin-bell/mock-admin-bell-api';
import { toAdminNotification, useLiveAdminNotifications } from './use-live-admin-notifications';

let api: ReturnType<typeof createMockAdminBellApi>;
vi.mock('./index', async (importOriginal) => ({
  ...(await importOriginal<typeof BellModule>()),
  loadAdminBellApi: () => Promise.resolve(api),
}));

const notice = (id: string, extra: Partial<BellNotice> = {}): BellNotice => ({
  id,
  type: 'resource.added',
  title: `Notice ${id}`,
  body: 'Sepsis First Hour Notes, for PLAB 1.',
  link: `/resources/${id}`,
  readAt: null,
  createdAt: '2026-12-22T09:00:00.000Z',
  ...extra,
});

function setup(enabled = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useLiveAdminNotifications(enabled), { wrapper });
}

beforeEach(() => {
  api = createMockAdminBellApi({
    latencyMs: 0,
    notices: [notice('n2'), notice('n1', { readAt: '2026-12-22T10:00:00.000Z' })],
  });
});

describe('useLiveAdminNotifications', () => {
  it('loads the bell with unread state', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.unreadCount).toBe(1);
    expect(result.current.items.map((item) => item.isRead)).toEqual([false, true]);
    expect(result.current.items[0]).toMatchObject({ kind: 'resource', href: '/resources/n2' });
  });

  it('marks one notice read and saves it', async () => {
    const markRead = vi.spyOn(api, 'markRead');
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.markRead('n2'));
    await waitFor(() => expect(result.current.unreadCount).toBe(0));
    expect(markRead).toHaveBeenCalledWith('n2');
    // An already read notice is not sent again.
    act(() => result.current.markRead('n1'));
    expect(markRead).toHaveBeenCalledTimes(1);
  });

  it('keeps the server unread total, which counts notices not loaded yet', async () => {
    const list = api.list.bind(api);
    vi.spyOn(api, 'list').mockImplementation(async () => ({ ...(await list()), unreadCount: 30 }));
    vi.spyOn(api, 'markRead').mockImplementation(() => new Promise(() => {}));
    const { result } = setup();
    await waitFor(() => expect(result.current.unreadCount).toBe(30));
    act(() => result.current.markRead('n2'));
    await waitFor(() => expect(result.current.unreadCount).toBe(29));
  });

  it('marks every notice read', async () => {
    const markAll = vi.spyOn(api, 'markAllRead');
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.markAllRead());
    await waitFor(() => expect(result.current.items.every((item) => item.isRead)).toBe(true));
    expect(markAll).toHaveBeenCalledTimes(1);
  });

  it('reloads when a new notice arrives on the socket', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    api.push(notice('n3', { type: 'resource.reported', title: 'A resource was reported' }));
    act(() => {
      emitAdminEvent('admin-notifications:new', { id: 'n3', unreadCount: 2 });
    });
    await waitFor(() => expect(result.current.items).toHaveLength(3));
    expect(result.current.items[0]).toMatchObject({ kind: 'report', severity: 'warning' });
    expect(result.current.unreadCount).toBe(2);
  });

  it('reloads when another tab reads notices', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    await api.markAllRead();
    act(() => {
      emitAdminEvent('admin-notifications:read', { unreadCount: 0 });
    });
    await waitFor(() => expect(result.current.unreadCount).toBe(0));
  });

  it('stays empty while disabled', () => {
    const { result } = setup(false);
    expect(result.current.items).toEqual([]);
    expect(result.current.unreadCount).toBe(0);
  });
});

describe('toAdminNotification', () => {
  it('drops links that leave the console', () => {
    expect(toAdminNotification(notice('x', { link: 'https://evil.example' })).href).toBeUndefined();
    expect(toAdminNotification(notice('x', { link: '//evil.example' })).href).toBeUndefined();
    expect(toAdminNotification(notice('x', { link: null })).href).toBeUndefined();
  });

  it('gives new tickets, reports and blocks their own icons', () => {
    const kindOf = (type: string) => {
      const { kind, severity } = toAdminNotification(notice('x', { type }));
      return { kind, severity };
    };
    expect(kindOf('support.ticket_created')).toEqual({ kind: 'ticket', severity: 'info' });
    expect(kindOf('support.ticket_assigned')).toEqual({ kind: 'ticket', severity: 'info' });
    expect(kindOf('moderation.report')).toEqual({ kind: 'report', severity: 'danger' });
    expect(kindOf('moderation.block')).toEqual({ kind: 'access', severity: 'warning' });
    expect(kindOf('groups.report')).toEqual({ kind: 'group', severity: 'warning' });
    expect(kindOf('feed.report')).toEqual({ kind: 'feed', severity: 'warning' });
  });

  it('shows failed payments and refunds with the payment icon and their link', () => {
    const failed = toAdminNotification(
      notice('x', { type: 'billing.payment_failed', link: '/billing/transactions/pay_1' }),
    );
    expect(failed).toMatchObject({ kind: 'payment', severity: 'danger' });
    expect(failed.href).toBe('/billing/transactions/pay_1');
    expect(toAdminNotification(notice('x', { type: 'billing.refunded' }))).toMatchObject({
      kind: 'payment',
      severity: 'info',
    });
  });

  it('falls back to a generic kind for types it does not know', () => {
    expect(toAdminNotification(notice('x', { type: 'something.new' }))).toMatchObject({
      kind: 'users',
      severity: 'info',
    });
  });
});
