import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { BookingsApi } from '../../api/contract';
import { createMockBookingsApi } from '@tests/fixtures/booking-management/mock-bookings-api';

import { SessionsPage } from './sessions-page';

let api: BookingsApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadBookingsApi: () => Promise.resolve(api),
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

vi.setConfig({ testTimeout: 15_000 });

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/bookings',
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  api = createMockBookingsApi({ latencyMs: 0 });
  signInWith(['bookings.view']);
});

describe('SessionsPage', () => {
  it('shows the summary and upcoming sessions with full names', async () => {
    renderWithQueries(<SessionsPage />);
    expect(await screen.findByText('Scheduled today')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Upcoming' })).toHaveAttribute('aria-selected', 'true');
    expect((await screen.findAllByText('Chidi Nwosu')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/—/)).toBeNull();
  });

  it('switches tabs and searches by candidate', async () => {
    const list = vi.spyOn(api, 'listSessions');
    renderWithQueries(<SessionsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ tab: 'history' })),
    );

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Kwame' } });
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ tab: 'history', search: 'Kwame' }),
      ),
    );
  });

  it('keeps Clear all inactive until a filter is chosen, then applies it', async () => {
    const list = vi.spyOn(api, 'listSessions');
    renderWithQueries(<SessionsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Filter sessions' });
    const clear = within(dialog).getByRole('button', { name: 'Clear all' });
    expect(clear).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Status'), { target: { value: 'noShow' } });
    expect(clear).toBeEnabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show sessions' }));

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: expect.objectContaining({ status: 'noShow' }) }),
      ),
    );
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
  });

  it('refuses a date range that ends before it starts', async () => {
    renderWithQueries(<SessionsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Filters/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Filter sessions' });
    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-01' } });
    expect(within(dialog).getByRole('button', { name: 'Show sessions' })).toBeDisabled();
  });

  it('asks for bookings.view', () => {
    signInWith([]);
    renderWithQueries(<SessionsPage />);
    expect(screen.getByText(/bookings\.view/)).toBeTruthy();
  });
});
