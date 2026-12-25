import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { BookingsApi } from '../../api/contract';
import {
  MOCK_CANDIDATES,
  createMockBookingsApi,
} from '@tests/fixtures/booking-management/mock-bookings-api';
import { ProblemsPage } from './problems-page';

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

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  api = createMockBookingsApi({ latencyMs: 0 });
  signInWith(['bookings.view', 'bookings.manage']);
});

describe('ProblemsPage', () => {
  it('shows open disputes with their message and count', async () => {
    renderWithQueries(<ProblemsPage />);
    expect(await screen.findByText(/room never loaded/)).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Disputes/ }).textContent).toContain('2');
  });

  it('reverses a no-show only once a note is written', async () => {
    const resolve = vi.spyOn(api, 'resolveDispute');
    renderWithQueries(<ProblemsPage />);
    await screen.findByText(/room never loaded/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Reverse no-show' })[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reverse no-show' }));
    expect(await within(dialog).findByText('Add a note before you continue.')).toBeTruthy();

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Room log' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reverse no-show' }));
    await waitFor(() =>
      expect(resolve).toHaveBeenCalledWith(expect.any(String), {
        outcome: 'reversed',
        note: 'Room log',
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('lifts a restriction from the Reliability tab', async () => {
    const lift = vi.spyOn(api, 'liftRestriction');
    renderWithQueries(<ProblemsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Reliability' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Lift restriction for Benjamin Carter' }))[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lift restriction' }));
    await waitFor(() => expect(lift).toHaveBeenCalledWith(MOCK_CANDIDATES.ben.id));
  });

  it('restricts for the number of days chosen', async () => {
    // Benjamin keeps his strikes once the restriction is lifted, so he stays flagged.
    await api.liftRestriction(MOCK_CANDIDATES.ben.id);

    const restrict = vi.spyOn(api, 'restrict');
    renderWithQueries(<ProblemsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Reliability' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Restrict Benjamin Carter' }))[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    const days = within(dialog).getByLabelText('Restrict for');
    expect(days).toHaveValue(14);
    fireEvent.change(days, { target: { value: '91' } });
    expect(within(dialog).getByText('Enter a whole number from 1 to 90.')).toBeTruthy();
    fireEvent.change(days, { target: { value: '5' } });
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Four strikes' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restrict booking' }));
    await waitFor(() =>
      expect(restrict).toHaveBeenCalledWith({
        userId: MOCK_CANDIDATES.ben.id,
        days: 5,
        note: 'Four strikes',
      }),
    );
  });

  it('views without acting when bookings.manage is missing', async () => {
    signInWith(['bookings.view']);
    renderWithQueries(<ProblemsPage />);
    expect(await screen.findByText(/room never loaded/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reverse no-show' })).toBeNull();
    expect(screen.getByText('You can view problems')).toBeTruthy();
  });
});
