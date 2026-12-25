import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { BookingsApi } from '../../api/contract';
import { ApiError } from '@/services/http/api-error';

import { createMockBookingsApi } from '@tests/fixtures/booking-management/mock-bookings-api';
import { BookingSettingsPage } from './booking-settings-page';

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

const field = (label: string) => screen.getByLabelText(label);

describe('BookingSettingsPage', () => {
  it('starts saved, with Save and Reset inactive', async () => {
    renderWithQueries(<BookingSettingsPage />);
    expect(await screen.findByLabelText('Requests expire after')).toHaveValue(7);
    expect(screen.getByText(/All changes saved/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeDisabled();
  });

  it('marks unsaved changes and saves them', async () => {
    const save = vi.spyOn(api, 'saveSettings');
    renderWithQueries(<BookingSettingsPage />);
    fireEvent.change(await screen.findByLabelText('Sessions a week (Free)'), {
      target: { value: '5' },
    });
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ weeklyBookingLimit: 5 })),
    );
    expect(await screen.findByText(/All changes saved/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeEnabled();
  });

  it('highlights a value out of range and does not save', async () => {
    const save = vi.spyOn(api, 'saveSettings');
    renderWithQueries(<BookingSettingsPage />);
    fireEvent.change(await screen.findByLabelText('Requests expire after'), {
      target: { value: '45' },
    });
    expect(screen.getByText('Enter a whole number from 1 to 30.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(toast.warning).toHaveBeenCalledWith({ title: 'Check the highlighted settings' });
    expect(save).not.toHaveBeenCalled();
  });

  it('shows field problems the server sends back', async () => {
    vi.spyOn(api, 'saveSettings').mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Invalid',
        fieldErrors: [{ field: 'maxPeople.group', issue: 'range' }],
      }),
    );
    renderWithQueries(<BookingSettingsPage />);
    fireEvent.change(await screen.findByLabelText('Join opens'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This value is out of range.')).toBeTruthy();
    expect(toast.error).toHaveBeenCalled();
  });

  it('adds and removes offered lengths, and discards changes', async () => {
    renderWithQueries(<BookingSettingsPage />);
    fireEvent.change(await screen.findByLabelText('Add a length'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      within(screen.getByRole('list', { name: 'Lengths offered' })).getByText('2 hours'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove 30 min' }));
    expect(screen.queryByRole('button', { name: 'Remove 30 min' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('button', { name: 'Remove 30 min' })).toBeTruthy();
    expect(screen.getByText(/All changes saved/)).toBeTruthy();
  });

  it('keeps private sessions on', async () => {
    renderWithQueries(<BookingSettingsPage />);
    expect(await screen.findByRole('switch', { name: /Private/ })).toBeDisabled();
  });

  it('is view only without bookings.manage', async () => {
    signInWith(['bookings.view']);
    renderWithQueries(<BookingSettingsPage />);
    expect(await screen.findByText('You can view these settings')).toBeTruthy();
    expect(field('Requests expire after')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
