import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type * as AccountApiModule from '../api';
import type { AccountApi } from '../api';
import { ACTIVITY, buildProfile, renderWithQueries, SESSIONS } from '../test-utils';
import { SecurityPage } from './security-page';

const api = {
  getProfile: vi.fn<AccountApi['getProfile']>(),
  listSessions: vi.fn<AccountApi['listSessions']>(),
  listSignInActivity: vi.fn<AccountApi['listSignInActivity']>(),
  signOutSession: vi.fn<AccountApi['signOutSession']>(),
  signOutOtherSessions: vi.fn<AccountApi['signOutOtherSessions']>(),
  reportSignInEvent: vi.fn<AccountApi['reportSignInEvent']>(),
  changePassword: vi.fn<AccountApi['changePassword']>(),
};
vi.mock('../api', async (importOriginal) => ({
  ...(await importOriginal<typeof AccountApiModule>()),
  loadAccountApi: () => Promise.resolve(api),
}));

const NEW_PASSWORD = 'Calm river at dawn!';

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.getProfile.mockResolvedValue(buildProfile());
  api.listSessions.mockResolvedValue(SESSIONS);
  api.listSignInActivity.mockResolvedValue(ACTIVITY);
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

describe('SecurityPage', () => {
  it('shows the password age, devices and sign-in activity', async () => {
    renderWithQueries(<SecurityPage />);

    expect(
      await screen.findByText('Last changed 42 days ago · must be changed every 90 days'),
    ).toBeInTheDocument();
    const devices = await screen.findByRole('list', { name: 'Signed-in devices' });
    expect(within(devices).getByText('This device')).toBeInTheDocument();
    expect(within(devices).getByText('Active now')).toBeInTheDocument();
    expect(within(devices).getByText('2 hours ago')).toBeInTheDocument();
    expect(screen.getByText('2 devices signed in to your account')).toBeInTheDocument();

    const activity = await screen.findByRole('list', { name: 'Sign-in activity' });
    expect(within(activity).getByText('Failed sign-in attempt')).toBeInTheDocument();
    expect(
      within(activity).getByText('Wrong password · Ibadan, NG · 41.58.•••.7'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View audit log' })).toHaveAttribute(
      'href',
      '/audit-logs',
    );
    // Access and permissions live on My profile, not here.
    expect(screen.getByRole('complementary', { name: 'Your account' })).toHaveTextContent(
      'Daniel Ubani',
    );
    expect(screen.queryByRole('heading', { name: 'Your access' })).not.toBeInTheDocument();
  });

  it('signs out one device and the other sessions', async () => {
    api.signOutSession.mockResolvedValue(undefined);
    api.signOutOtherSessions.mockResolvedValue({ signedOutCount: 1 });
    renderWithQueries(<SecurityPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out Safari on iPhone 15' }));
    await waitFor(() => expect(api.signOutSession).toHaveBeenCalledWith('ses_iphone'));

    fireEvent.click(screen.getByRole('button', { name: 'Sign out other sessions' }));
    await waitFor(() => expect(api.signOutOtherSessions).toHaveBeenCalled());
  });

  it('shows the empty states for a single device and no activity', async () => {
    api.listSessions.mockResolvedValue(SESSIONS.slice(0, 1));
    api.listSignInActivity.mockResolvedValue([]);
    renderWithQueries(<SecurityPage />);

    expect(await screen.findByText('Only this device is signed in')).toBeInTheDocument();
    expect(
      screen.getByText('No other active sessions. You’re only signed in here.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out other sessions' })).toBeNull();
    expect(await screen.findByText('No sign-in activity yet')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View audit log' })).toBeNull();
  });

  it('keeps the page usable when the sessions fail to load', async () => {
    api.listSessions.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'err_3a9f0' }),
    );
    renderWithQueries(<SecurityPage />);

    expect(await screen.findByText('We couldn’t load your sessions')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your account is still secure. Try again. If it keeps happening, quote reference err_3a9f0.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Sign-in activity' })).toBeInTheDocument();
  });

  it('reports a failed attempt as "This wasn’t me"', async () => {
    api.reportSignInEvent.mockResolvedValue(undefined);
    renderWithQueries(<SecurityPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'This wasn’t me' }));
    await waitFor(() => expect(api.reportSignInEvent).toHaveBeenCalledWith('evt_failed'));
  });
});

describe('Change password', () => {
  async function openDialog() {
    renderWithQueries(<SecurityPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    return screen.getByRole('dialog', { name: 'Change password' });
  }

  function fill(dialog: HTMLElement, current: string, next: string, confirm = next) {
    fireEvent.change(within(dialog).getByLabelText('Current password'), {
      target: { value: current },
    });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: next } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), {
      target: { value: confirm },
    });
  }

  it('rates the new password and enables Update once the rules pass', async () => {
    const dialog = await openDialog();
    const update = within(dialog).getByRole('button', { name: 'Update password' });
    expect(update).toBeDisabled();

    fill(dialog, 'old-password', 'short');
    expect(within(dialog).getByText('Weak')).toBeInTheDocument();
    expect(update).toBeDisabled();

    fill(dialog, 'old-password', NEW_PASSWORD);
    expect(within(dialog).getByText('Very strong')).toBeInTheDocument();
    expect(update).toBeEnabled();
  });

  it('explains a wrong current password with the attempts left', async () => {
    api.changePassword.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'INVALID_CREDENTIALS',
        message: 'x',
        meta: { attemptsRemaining: 4 },
      }),
    );
    const dialog = await openDialog();
    fill(dialog, 'wrong-password', NEW_PASSWORD);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));

    expect(
      await within(dialog).findByText(
        'Current password is incorrect. 4 attempts left before a 15-minute lock.',
      ),
    ).toBeInTheDocument();
  });

  it('rejects a confirmation that doesn’t match', async () => {
    const dialog = await openDialog();
    fill(dialog, 'old-password', NEW_PASSWORD, 'Calm river at dusk!');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));

    expect(await within(dialog).findByText('These passwords don’t match.')).toBeInTheDocument();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it('updates the password and marks it as changed', async () => {
    api.changePassword.mockResolvedValue({ otherSessionsSignedOut: 2 });
    const dialog = await openDialog();
    fill(dialog, 'old-password', NEW_PASSWORD);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Updated')).toBeInTheDocument();
    expect(
      screen.getByText('Changed just now · your other sessions were signed out'),
    ).toBeInTheDocument();
    expect(api.changePassword).toHaveBeenCalledWith({
      currentPassword: 'old-password',
      newPassword: NEW_PASSWORD,
    });
  });
});
