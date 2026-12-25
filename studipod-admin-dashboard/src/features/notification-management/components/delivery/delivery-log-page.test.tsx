import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';
import { emitAdminEvent } from '@/services/realtime/admin-events';

import type * as ApiModule from '../../api';
import type { NotificationApi } from '../../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { DeliveryLogPage } from './delivery-log-page';

let api: NotificationApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadNotificationApi: () => Promise.resolve(api),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('@/components/ui/toast', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notify: toast,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/notifications/delivery-log',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  toast.success.mockReset();
  api = createMockNotificationApi({ latencyMs: 0 });
  signInWith(['notifications.view', 'notifications.manage']);
});

const table = () => screen.findByRole('table', { name: 'Messages sent' });

async function openFailed(person: string) {
  fireEvent.click(await screen.findByRole('tab', { name: /^Failed/ }));
  await waitFor(async () => expect(within(await table()).queryByText('Delivered')).toBeNull());
  const list = await table();
  fireEvent.click(await within(list).findByRole('button', { name: new RegExp(`to ${person}$`) }));
  return screen.findByRole('dialog');
}

describe('DeliveryLogPage', () => {
  // Sample messages are dated minutes before now; pin midday so "today" never crosses midnight.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18, 13, 0) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it('lists today’s messages with the failed count', async () => {
    renderWithQueries(<DeliveryLogPage />);
    const list = await table();
    expect(within(list).getAllByRole('row').length).toBe(9);
    expect(await screen.findByText(/failed today$/)).toBeTruthy();
    expect(screen.getByText(/Showing 1–8 of \d+ today · newest first/)).toBeTruthy();
  });

  it('filters by failed, channel and search', async () => {
    renderWithQueries(<DeliveryLogPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /^Failed/ }));
    await waitFor(async () => expect(within(await table()).queryByText('Delivered')).toBeNull());
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the delivery log' }), {
      target: { value: 'nobody here' },
    });
    expect(await screen.findByText('Nothing matches “nobody here”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await within(await table()).findAllByText('Failed')).not.toHaveLength(0);
  });

  it('sends a failed message again', async () => {
    renderWithQueries(<DeliveryLogPage />);
    const dialog = await openFailed('Tunde Bakare');
    expect(await within(dialog).findByText('Why it failed')).toBeTruthy();
    expect(await within(dialog).findByText('Why it was sent')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.objectContaining({ title: 'Sent again' })),
    );
  });

  it('says when it failed again', async () => {
    renderWithQueries(<DeliveryLogPage />);
    const dialog = await openFailed('Kwame Asante');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));
    expect(await screen.findByText('It failed again')).toBeTruthy();
    expect(screen.getByText('Kwame Asante still hasn’t got it.')).toBeTruthy();
  });

  it('explains a message that can’t be sent again, without Send again', async () => {
    renderWithQueries(<DeliveryLogPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /^Failed/ }));
    await waitFor(async () => expect(within(await table()).queryByText('Delivered')).toBeNull());
    const list = await table();
    fireEvent.click(await within(list).findByRole('button', { name: /^Verify email/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('They must change it when they sign in')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).toBeNull();
  });

  it('hides Send again without notifications.manage', async () => {
    signInWith(['notifications.view']);
    renderWithQueries(<DeliveryLogPage />);
    const dialog = await openFailed('Tunde Bakare');
    await within(dialog).findByText('Why it was sent');
    expect(within(dialog).queryByRole('button', { name: 'Send again' })).toBeNull();
  });

  it('refreshes when the socket reports a failure', async () => {
    const list = vi.spyOn(api, 'listDeliveries');
    renderWithQueries(<DeliveryLogPage />);
    await table();
    const before = list.mock.calls.length;
    act(() => {
      emitAdminEvent('notifications:failed', { deliveryId: 'd1' });
    });
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(before));
  });
});
