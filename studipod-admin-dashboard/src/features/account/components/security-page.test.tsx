import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type * as AccountApiModule from '../api';
import type { AccountApi } from '../api';
import type { SignInEvent } from '../api/contract';
import {
  ACTIVITY,
  buildProfile,
  renderWithQueries,
  SESSIONS,
} from '@tests/support/account/test-utils';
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
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** The value of an overview tile, found by its label. */
function tileValue(overview: HTMLElement, label: string) {
  const term = within(overview).getByText(label, { selector: 'dt' });
  const value = term.parentElement?.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`No value for ${label}`);
  return value;
}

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
    expect(screen.getByRole('region', { name: 'Your account' })).toHaveTextContent('Daniel Ubani');
    expect(screen.queryByRole('region', { name: 'Access' })).not.toBeInTheDocument();
  });

  it('sums up password health, devices and failed sign-ins', async () => {
    renderWithQueries(<SecurityPage />);

    const overview = await screen.findByRole('region', { name: 'Security overview' });
    expect(within(overview).getByText('Healthy')).toBeInTheDocument();
    expect(within(overview).getByText('Changed 42 days ago')).toBeInTheDocument();
    expect(within(overview).getByText('Including this one')).toBeInTheDocument();
    await waitFor(() => expect(tileValue(overview, 'Signed-in devices')).toHaveTextContent('2'));
    await waitFor(() => expect(tileValue(overview, 'Failed sign-ins')).toHaveTextContent('1'));
    expect(within(overview).getByText('Last 30 days')).toBeInTheDocument();
  });

  it.each([
    [80, 'Expires soon', 'Changed 80 days ago · 10 days left'],
    [95, 'Expired', 'Changed 95 days ago · change it now'],
  ])('flags a password changed %i days ago as %s', async (days, status, detail) => {
    api.getProfile.mockResolvedValue(
      buildProfile({ password: { lastChangedAt: daysAgo(days), maxAgeDays: 90 } }),
    );
    renderWithQueries(<SecurityPage />);

    const overview = await screen.findByRole('region', { name: 'Security overview' });
    expect(within(overview).getByText(status)).toBeInTheDocument();
    expect(within(overview).getByText(detail)).toBeInTheDocument();
  });

  it('says a tile is not available when its data fails to load', async () => {
    api.listSignInActivity.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' }),
    );
    renderWithQueries(<SecurityPage />);

    const overview = await screen.findByRole('region', { name: 'Security overview' });
    await waitFor(() =>
      expect(tileValue(overview, 'Failed sign-ins')).toHaveTextContent('Not available'),
    );
  });

  it('lists only the 5 most recent sign-ins, newest first, with a link to the rest', async () => {
    const events: SignInEvent[] = Array.from({ length: 7 }, (_, index) => ({
      id: `evt_${index}`,
      type: 'SIGN_IN_SUCCEEDED',
      at: new Date(Date.now() - (index + 1) * 3_600_000).toISOString(),
      deviceLabel: `Device ${index}`,
      location: 'Lagos, NG',
      ipMasked: null,
      failureReason: null,
      otherSessionsSignedOut: null,
      reportedAt: null,
    }));
    // The API order is not trusted: send the oldest first.
    api.listSignInActivity.mockResolvedValue([...events].reverse());
    renderWithQueries(<SecurityPage />);

    const activity = await screen.findByRole('list', { name: 'Sign-in activity' });
    const rows = within(activity).getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('Device 0');
    expect(rows[4]).toHaveTextContent('Device 4');
    expect(within(activity).queryByText(/Device 5/)).toBeNull();
    expect(screen.getByText('Showing the 5 most recent sign-ins.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'View audit log' })).toHaveLength(1);
  });

  it('shows every sign-in without the footer when there are 5 or fewer', async () => {
    renderWithQueries(<SecurityPage />);

    const activity = await screen.findByRole('list', { name: 'Sign-in activity' });
    expect(within(activity).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Showing the 5 most recent sign-ins.')).toBeNull();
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
