import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeleteAccountDialog } from '@/features/authentication/components/delete-account-dialog';
import { LogInForm } from '@/features/authentication/components/log-in-form';
import { SignUpForm } from '@/features/authentication/components/sign-up-form';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push }) }));

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  replace.mockClear();
  push.mockClear();
  useSessionStore.setState({ session: null, lastEmail: null, deletedEmail: null, ssoNotice: null });
  // jsdom has no <dialog> modal support.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('SignUpForm', () => {
  it('shows every validation message from the design', async () => {
    renderWithIntl(<SignUpForm />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'daniel.ubani@nhs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Enter your first name')).toBeTruthy();
    expect(screen.getByText('Enter your last name')).toBeTruthy();
    expect(screen.getByText('Enter a full email address, like name@example.com')).toBeTruthy();
    expect(screen.getByText('Accept the Terms and Privacy Policy to continue')).toBeTruthy();
  });

  it('explains that the email already has an account', async () => {
    renderWithIntl(<SignUpForm />);

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Daniel' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Ubani' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'daniel.ubani@nhs.net' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Practise2026!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('This email already has an account', {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Log in →' }).getAttribute('href')).toBe('/login');
  });
  it('rates the password as it is typed and gives one tip', () => {
    renderWithIntl(<SignUpForm />);
    const password = screen.getByLabelText('Password');
    expect(password.getAttribute('placeholder')).toBe('Create a password');
    expect(screen.queryByText(/^Strength/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Okafor' } });
    fireEvent.change(password, { target: { value: 'Password123!' } });
    expect(screen.getByText('Too weak')).toBeTruthy();
    expect(screen.getByText(/This is a commonly used password/)).toBeTruthy();

    fireEvent.change(password, { target: { value: 'Okafor2026!x' } });
    expect(screen.getByText('Fair')).toBeTruthy();
    expect(screen.getByText(/Avoid using your name or email/)).toBeTruthy();

    fireEvent.change(password, { target: { value: 'Tr0ub4dor&3x!' } });
    expect(screen.getByText('Strong')).toBeTruthy();
  });
});

describe('LogInForm', () => {
  it('says how many tries are left after a wrong password', async () => {
    renderWithIntl(<LogInForm reason={null} next={null} />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'daniel.ubani@nhs.net' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(
      await screen.findByText('Email or password is incorrect', {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Check both and try again. 4 more tries before logging in pauses for 15 minutes.',
      ),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it('logs in and goes to onboarding while the profile set-up is unfinished', async () => {
    renderWithIntl(<LogInForm reason={null} next="/sessions" />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'daniel.ubani@nhs.net' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding'), { timeout: 3_000 });
    expect(useSessionStore.getState().session?.candidate.firstName).toBe('Daniel');
  });

  it('prefills the email and explains an expired session', () => {
    useSessionStore.setState({ lastEmail: 'daniel.ubani@nhs.net' });
    renderWithIntl(<LogInForm reason="session-expired" next={null} />);

    expect(screen.getByText('You’ve been logged out')).toBeTruthy();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('daniel.ubani@nhs.net');
  });
});

describe('DeleteAccountDialog', () => {
  it('keeps Delete account off until DELETE and a password are entered', () => {
    renderWithIntl(<DeleteAccountDialog open onClose={() => undefined} />);
    const deleteButton = screen.getByRole('button', {
      name: 'Delete account',
    }) as HTMLButtonElement;

    expect(deleteButton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), {
      target: { value: 'delete' },
    });
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'Password123' } });
    expect(deleteButton.disabled).toBe(true);

    act(() => {
      fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), {
        target: { value: 'DELETE' },
      });
    });
    expect(deleteButton.disabled).toBe(false);
  });
});
