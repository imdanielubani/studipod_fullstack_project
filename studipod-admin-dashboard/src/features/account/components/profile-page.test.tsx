import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type * as AccountApiModule from '../api';
import type { AccountApi } from '../api';
import { buildProfile, renderWithQueries } from '../test-utils';
import { ProfilePage } from './profile-page';

const api = {
  getProfile: vi.fn<AccountApi['getProfile']>(),
  updateProfile: vi.fn<AccountApi['updateProfile']>(),
};
vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof AccountApiModule>()),
  loadAccountApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  useSessionStore.setState({
    status: 'authenticated',
    administrator: {
      id: 'adm_1',
      email: 'daniel.ubani@studipod.com',
      firstName: 'Daniel',
      lastName: 'Ubani',
      roles: ['super-admin'],
      permissions: ['*'],
    },
  });
});

describe('ProfilePage', () => {
  it('shows the loading state, then the profile and access summary', async () => {
    api.getProfile.mockResolvedValue(buildProfile());
    renderWithQueries(<ProfilePage />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your profile…');
    expect(await screen.findByRole('heading', { name: 'Personal details' })).toBeInTheDocument();

    const summary = screen.getByRole('complementary', { name: 'Your account' });
    expect(within(summary).getByText('Daniel Ubani')).toBeInTheDocument();
    expect(within(summary).getByText('West Africa Time (UTC+1)')).toBeInTheDocument();
    expect(within(summary).getByText('adm_01HV3QK9')).toBeInTheDocument();
    // Roles show once, on the identity card; the access card has the counts and the link.
    expect(within(summary).getByText('Super Admin')).toBeInTheDocument();
    expect(screen.getAllByText('Super Admin')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Your access' })).toBeInTheDocument();
    expect(screen.getByText('52')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View permission list' })).toHaveAttribute(
      'href',
      '/roles-permissions',
    );
    expect(screen.getByRole('group', { name: 'Contact' })).toContainElement(
      screen.getByLabelText('Work email'),
    );
    expect(screen.getByLabelText('Display name')).toHaveValue('Daniel Ubani');
    expect(screen.getByLabelText('Work email')).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('asks a new admin to finish setting up', async () => {
    api.getProfile.mockResolvedValue(
      buildProfile({ displayName: null, jobTitle: null, phoneMasked: null }),
    );
    renderWithQueries(<ProfilePage />);

    expect(await screen.findByText('Finish setting up your profile')).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveAttribute(
      'placeholder',
      'e.g. Daniel Ubani',
    );
  });

  it('highlights invalid fields and saves nothing', async () => {
    api.getProfile.mockResolvedValue(buildProfile());
    renderWithQueries(<ProfilePage />);

    fireEvent.change(await screen.findByLabelText('Display name'), { target: { value: 'D' } });
    fireEvent.change(screen.getByLabelText('Phone (for security alerts)'), {
      target: { value: '+234 803' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('We couldn’t save your profile')).toBeInTheDocument();
    expect(
      screen.getByText('Fix the 2 highlighted fields, then save again. Nothing else was changed.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Use at least 2 characters.')).toBeInTheDocument();
    expect(api.updateProfile).not.toHaveBeenCalled();
  });

  it('saves changes, keeps the masked phone out, and updates the shown name', async () => {
    api.getProfile.mockResolvedValue(buildProfile());
    api.updateProfile.mockImplementation((update) =>
      Promise.resolve(buildProfile({ ...update, displayName: update.displayName })),
    );
    renderWithQueries(<ProfilePage />);

    fireEvent.change(await screen.findByLabelText('First name'), { target: { value: 'Dan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled());
    expect(api.updateProfile).toHaveBeenCalledWith({
      firstName: 'Dan',
      lastName: 'Ubani',
      displayName: 'Daniel Ubani',
      jobTitle: 'Platform Lead',
    });
    expect(useSessionStore.getState().administrator?.firstName).toBe('Dan');
  });

  it('cancels unsaved edits', async () => {
    api.getProfile.mockResolvedValue(buildProfile());
    renderWithQueries(<ProfilePage />);

    const jobTitle = await screen.findByLabelText('Job title');
    fireEvent.change(jobTitle, { target: { value: 'Ops' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(jobTitle).toHaveValue('Platform Lead'));
  });

  it('explains a load failure with the reference and retries', async () => {
    api.getProfile.mockRejectedValueOnce(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'err_7d21c' }),
    );
    api.getProfile.mockResolvedValueOnce(buildProfile());
    renderWithQueries(<ProfilePage />);

    expect(await screen.findByText('We couldn’t load your profile')).toBeInTheDocument();
    expect(screen.getByText(/quote reference err_7d21c\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Personal details' })).toBeInTheDocument();
  });
});
