import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountApi } from '@/features/settings/api/account';
import {
  createMockAccountApi,
  mockE164,
  type MockAccountOptions,
} from '@/features/settings/api/account/mock-account-api';
import { ConfirmEmail } from '@/features/settings/components/confirm-email';
import { ConnectedAccounts } from '@/features/settings/components/sections/connected-accounts';
import { DownloadData } from '@/features/settings/components/sections/download-data';
import { PersonalInformation } from '@/features/settings/components/sections/personal-information';
import { SecuritySettings } from '@/features/settings/components/sections/security-settings';
import { formatBytes, formatWhen, placeOf } from '@/features/settings/lib/account-format';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings',
}));

// The account API is the in-memory mock, answering at once; each test starts a fresh account.
let api: AccountApi;
function freshAccount(options: MockAccountOptions = {}): AccountApi {
  api = createMockAccountApi({ latencyMs: 0, popupMs: 0, ...options });
  return api;
}
vi.mock('@/features/settings/api/account', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, loadAccountApi: () => Promise.resolve(api) };
});

function renderWithIntl(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description?: string } | undefined;

beforeEach(() => {
  freshAccount();
  useSettingsStore.getState().reset();
  useSessionStore.getState().clearSession();
  notifySuccess.mockClear();
  push.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Personal information', () => {
  it('saves the names to the account and shows them across the app', async () => {
    renderWithIntl(<PersonalInformation preview="default" />);
    const first = await screen.findByLabelText('First name');
    fireEvent.change(first, { target: { value: 'Danny' } });
    expect(screen.getByText('Shown as “Danny Ubani”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Changes saved'));
    expect((await api.getAccount()).firstName).toBe('Danny');
    expect(useSettingsStore.getState().personal.firstName).toBe('Danny');
  });

  it('has no registration number field', async () => {
    renderWithIntl(<PersonalInformation preview="default" />);
    await screen.findByLabelText('First name');
    expect(screen.queryByText(/registration/i)).toBeNull();
    expect(screen.getByLabelText('Mobile number (optional)')).toBeTruthy();
  });

  it('asks for a first name', async () => {
    renderWithIntl(<PersonalInformation preview="default" />);
    fireEvent.change(await screen.findByLabelText('First name'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Enter your first name.')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('stores a mobile number in international form and explains one it can’t read', async () => {
    renderWithIntl(<PersonalInformation preview="default" />);
    const mobile = await screen.findByLabelText('Mobile number (optional)');
    expect(screen.getByText('Coming later. Not used yet.')).toBeTruthy();
    fireEvent.change(mobile, { target: { value: 'call me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enter a mobile number with its country code/)).toBeTruthy();

    fireEvent.change(mobile, { target: { value: '07700 900123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect((mobile as HTMLInputElement).value).toBe('+447700900123'));
  });

  it('fails the first save in the error preview, then Try again works', async () => {
    renderWithIntl(<PersonalInformation preview="error" />);
    fireEvent.change(await screen.findByLabelText('Last name'), {
      target: { value: 'Ubani-Smith' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/3ST9-25/)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Changes saved'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('changes the email only after the link, with Resend and Cancel meanwhile', async () => {
    renderWithIntl(<PersonalInformation preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change email' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change your email' });
    fireEvent.change(within(dialog).getByLabelText('New email'), { target: { value: 'nope' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send link' }));
    expect(within(dialog).getByText('Enter a valid email address.')).toBeTruthy();
    expect(within(dialog).getByText('Enter your password.')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('New email'), {
      target: { value: 'daniel.ubani@gmail.com' },
    });
    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'wrong' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send link' }));
    expect(await within(dialog).findByText('That password isn’t right.')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send link' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Check your new inbox'));
    expect((await api.getAccount()).email).toBe('daniel.ubani@nhs.net');
    expect(await screen.findByText('Waiting')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Resend link' }));
    expect(await screen.findByText('Wait a minute before sending another link.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel change' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Email change cancelled'));
    expect((await api.getAccount()).pendingEmail).toBeNull();
  });

  it('asks Google or Apple accounts to set a password before changing the email', async () => {
    freshAccount({ hasPassword: false });
    renderWithIntl(<PersonalInformation preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change email' }));
    const dialog = await screen.findByRole('dialog', { name: 'Set a password first' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Email me a link' }));
    expect(await within(dialog).findByText('Check your inbox')).toBeTruthy();
  });
});

describe('Password & security', () => {
  it('lists the devices from the account and logs one out', async () => {
    renderWithIntl(<SecuritySettings />);
    expect(await screen.findByText('Chrome on macOS')).toBeTruthy();
    expect(screen.getByText('This device')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Log out of Safari on iPhone' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Log out of Safari on iPhone?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Logged out of Safari on iPhone'));
    expect((await api.listDevices()).map((device) => device.device)).toEqual([
      'Chrome on macOS',
      'Edge on Windows',
    ]);
  });

  it('logs out everywhere else', async () => {
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Log out everywhere else' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Log out everywhere else?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out others' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Logged out everywhere else'));
    expect(await api.listDevices()).toHaveLength(1);
  });

  it('changes the password with the sign-up rules and says when the current one is wrong', async () => {
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change your password' });
    const fill = (label: string, value: string) =>
      fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    fill('Current password', 'nope');
    fill('New password', 'longenough');
    fill('Confirm new password', 'longenough');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(
      within(dialog).getByText(
        'Use 8 or more characters with a letter, a number and a special character.',
      ),
    ).toBeTruthy();

    fill('New password', 'Copper!Meadow47');
    fill('Confirm new password', 'Copper!Meadow47');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await within(dialog).findByText('That password isn’t right.')).toBeTruthy();

    fill('Current password', 'Password123');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Password changed'));
    expect(await api.listDevices()).toHaveLength(1);
  });

  it('offers to set a password to accounts that log in with Google or Apple', async () => {
    freshAccount({ hasPassword: false });
    renderWithIntl(<SecuritySettings />);
    expect(await screen.findByText(/You log in with Google or Apple/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Set a password' }));
    expect(await screen.findByText(/We sent a link to set your password/)).toBeTruthy();
  });

  it('checks the code is 6 digits before sending it', async () => {
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    const dialog = await screen.findByRole('dialog', { name: 'Turn on two-step verification' });
    const code = within(dialog).getByLabelText('6-digit code from the app');
    fireEvent.change(code, { target: { value: '48a2' } });
    expect((code as HTMLInputElement).value).toBe('482');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verify and turn on' }));
    expect(within(dialog).getByText('Enter the 6-digit code from the app.')).toBeTruthy();
  });
});

describe('Two-step verification', () => {
  async function turnOn() {
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    const dialog = await screen.findByRole('dialog', { name: 'Turn on two-step verification' });
    // The key comes from the API, drawn as a QR code and shown to type by hand.
    expect(
      await within(dialog).findByRole('img', { name: 'QR code for your authenticator app' }),
    ).toBeTruthy();
    expect(within(dialog).getByTestId('two-step-key').textContent).toMatch(
      /^[A-Z2-7]{4}( [A-Z2-7]{4})+$/,
    );
    fireEvent.change(within(dialog).getByLabelText('6-digit code from the app'), {
      target: { value: '123456' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verify and turn on' }));
    return dialog;
  }

  it('turns on with the app, shows the recovery codes once, then says it is on', async () => {
    renderWithIntl(<SecuritySettings />);
    expect(await screen.findByText(/Add a code from an authenticator app/)).toBeTruthy();
    const dialog = await turnOn();

    const list = await within(dialog).findByRole('list', { name: 'Your recovery codes' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(within(dialog).getByRole('button', { name: 'Download .txt' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Close' })?.hasAttribute('disabled')).toBe(
      true,
    );
    const done = within(dialog).getByRole('button', { name: 'Done' });
    expect(done.hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(dialog).getByLabelText('I’ve saved these codes somewhere safe'));
    fireEvent.click(done);

    await waitFor(() => expect(lastToast()?.title).toBe('Two-step verification is on'));
    expect(await screen.findByText('10 recovery codes left')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeTruthy();
    expect(await api.twoStepStatus()).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });
  });

  it('says when the code is wrong, with the tries left', async () => {
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    const dialog = await screen.findByRole('dialog', { name: 'Turn on two-step verification' });
    await within(dialog).findByTestId('two-step-key');
    fireEvent.change(within(dialog).getByLabelText('6-digit code from the app'), {
      target: { value: '000000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verify and turn on' }));
    expect(await within(dialog).findByText(/That code isn’t right\. 4 attempts left/)).toBeTruthy();
    expect((await api.twoStepStatus()).enabled).toBe(false);
  });

  it('makes new recovery codes with a code from the app', async () => {
    await api.startTwoStepSetup();
    await api.confirmTwoStepSetup('123456');
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'New recovery codes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make new recovery codes' });
    fireEvent.change(within(dialog).getByLabelText('6-digit code from your authenticator app'), {
      target: { value: '654321' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make new codes' }));
    expect(await within(dialog).findByRole('list', { name: 'Your recovery codes' })).toBeTruthy();
  });

  it('can confirm new recovery codes with the password instead', async () => {
    await api.startTwoStepSetup();
    await api.confirmTwoStepSetup('123456');
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'New recovery codes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make new recovery codes' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use your password instead' }));
    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make new codes' }));
    expect(await within(dialog).findByText('That password isn’t right.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make new codes' }));
    expect(await within(dialog).findByRole('list', { name: 'Your recovery codes' })).toBeTruthy();
  });

  it('turns off with the password and a recovery code', async () => {
    await api.startTwoStepSetup();
    const { recoveryCodes } = await api.confirmTwoStepSetup('123456');
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Turn off two-step verification?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    expect(within(dialog).getByText('Enter your password.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the 6-digit code from the app.')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use a recovery code instead' }));
    fireEvent.change(within(dialog).getByLabelText('Recovery code'), {
      target: { value: recoveryCodes[0]!.toUpperCase() },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Two-step verification is off'));
    expect((await api.twoStepStatus()).enabled).toBe(false);
  });

  it('turns off without a password for accounts that log in with Google', async () => {
    freshAccount({ hasPassword: false });
    await api.startTwoStepSetup();
    await api.confirmTwoStepSetup('123456');
    renderWithIntl(<SecuritySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Turn off two-step verification?',
    });
    expect(within(dialog).queryByLabelText('Your password')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('6-digit code from your authenticator app'), {
      target: { value: '000000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    expect(await within(dialog).findByText(/That code isn’t right/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('6-digit code from your authenticator app'), {
      target: { value: '246810' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Two-step verification is off'));
  });
});

describe('Connected accounts', () => {
  it('connects Google, then disconnects it', async () => {
    renderWithIntl(<ConnectedAccounts />);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Google connected'));
    expect(await screen.findByText(/daniel\.ubani@gmail\.com/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Google' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Disconnect Google?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Google disconnected'));
    expect((await api.signInMethods()).linked).toHaveLength(0);
  });

  it('keeps the only way to log in', async () => {
    freshAccount({ hasPassword: false });
    renderWithIntl(<ConnectedAccounts />);
    expect(await screen.findByText('Only way to log in')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Disconnect Google' })).toBeNull();
    expect(screen.getByText('No password yet. Set one in Password & security.')).toBeTruthy();
  });

  it('shows Apple and Google until one is connected, then only that one', async () => {
    renderWithIntl(<ConnectedAccounts />);
    expect(await screen.findByRole('button', { name: 'Connect Apple' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Google' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Google connected'));
    expect(await screen.findByRole('button', { name: 'Disconnect Google' })).toBeTruthy();
    expect(screen.queryByText('Apple')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect Apple' })).toBeNull();
  });

  it('shows only Google to someone who logs in with Google', async () => {
    freshAccount({ hasPassword: false });
    renderWithIntl(<ConnectedAccounts />);
    expect(await screen.findByText('Google')).toBeTruthy();
    expect(screen.queryByText('Apple')).toBeNull();
  });

  it('lists Google Calendar and Outlook with Connect, never Coming soon', async () => {
    renderWithIntl(<ConnectedAccounts />);
    expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Microsoft Outlook' })).toBeTruthy();
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(
      screen.getByText(
        'StudiPod only adds, updates and removes your sessions. It never reads your calendar.',
      ),
    ).toBeTruthy();
  });
});

describe('Download your data', () => {
  it('requests the file once a day and shows it is being prepared', async () => {
    renderWithIntl(<DownloadData preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Request my data' }));
    expect(await screen.findByText('Preparing your file')).toBeTruthy();
    expect(lastToast()?.title).toBe('Request received');
    await expect(api.requestDataExport()).rejects.toMatchObject({ code: 'DATA_EXPORT_TOO_SOON' });
  });

  it('offers the file once it is ready, and when another can be asked for', async () => {
    const requested = new Date();
    let now = requested;
    freshAccount({ now: () => now });
    await api.requestDataExport();
    now = new Date(requested.getTime() + 5 * 60_000);
    renderWithIntl(<DownloadData preview="default" />);
    expect(await screen.findByText('Your data is ready')).toBeTruthy();
    const download = screen.getByRole('link', { name: 'Download' });
    expect(download.getAttribute('download')).toBe('studipod-data.json');
    expect(screen.getByText(/studipod-data\.json · 47 KB · link expires/)).toBeTruthy();
    expect(screen.getByText(/You can ask again/)).toBeTruthy();
  });

  it('shows the ready file in the ready preview', () => {
    renderWithIntl(<DownloadData preview="ready" />);
    expect(screen.getByText(/studipod-data\.json · 4\.2 MB/)).toBeTruthy();
  });
});

describe('Confirm your new email', () => {
  it('confirms a link and offers to log in when signed out', async () => {
    renderWithIntl(<ConfirmEmail token="sample" />);
    expect(await screen.findByText('Your email is changed')).toBeTruthy();
    expect(screen.getByText(/daniel\.ubani@gmail\.com/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(push).toHaveBeenCalledWith('/login');
  });

  it('explains an expired link', async () => {
    renderWithIntl(<ConfirmEmail token="expired" />);
    expect(await screen.findByText('This link has expired')).toBeTruthy();
  });
});

describe('account helpers', () => {
  it('reads mobile numbers like the API does', () => {
    expect(mockE164('+44 7700 900123', null)).toBe('+447700900123');
    expect(mockE164('07700 900123', 'GB')).toBe('+447700900123');
    expect(mockE164('call me', 'GB')).toBeNull();
  });

  it('words times, sizes and places', () => {
    const now = new Date('2026-12-15T12:00:00');
    expect(formatWhen('2026-12-15T08:12:00', now)).toEqual({ kind: 'today', text: '8:12 AM' });
    expect(formatWhen('2026-12-15T00:05:00', now)).toEqual({ kind: 'today', text: '12:05 AM' });
    expect(formatWhen('2026-12-14T08:12:00', now).kind).toBe('yesterday');
    expect(formatWhen('2026-11-23T08:12:00', now)).toEqual({ kind: 'day', text: 'Mon 23 Nov' });
    expect(formatBytes(48_213)).toBe('47 KB');
    expect(formatBytes(4_404_019)).toBe('4.2 MB');
    expect(formatBytes(10)).toBe('1 KB');
    expect(placeOf('London, GB')).toBe('London');
    expect(placeOf('NG')).toBe('Nigeria');
    expect(placeOf(null)).toBeNull();
  });
});
