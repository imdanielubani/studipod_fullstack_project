import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ForgotPasswordForm } from '@/features/authentication/components/forgot-password-form';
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
  useSessionStore.setState({ session: null, lastEmail: null, ssoNotice: null });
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
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(
      screen.getByText('Agree to the Terms of Service and Privacy Policy to create your account'),
    ).toBeTruthy();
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
    const alert = within(screen.getByRole('alert'));
    expect(alert.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
    expect(alert.getByRole('link', { name: 'Reset password' }).getAttribute('href')).toBe(
      '/forgot-password',
    );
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
  it('puts Forgot password under the password, beside Keep me logged in', () => {
    renderWithIntl(<LogInForm reason={null} next={null} />);

    const forgot = screen.getByRole('link', { name: 'Forgot password?' });
    const keep = screen.getByLabelText('Keep me logged in for 30 days');
    const password = screen.getByLabelText('Password', { exact: true });
    expect(forgot.getAttribute('href')).toBe('/forgot-password');
    // Document order: password field, then the checkbox, then the link.
    expect(password.compareDocumentPosition(keep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(keep.compareDocumentPosition(forgot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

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
        'Check your email and password, then try again. You have 4 attempts left before logging in is paused.',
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

  it('explains that a blocked account can’t log in', async () => {
    renderWithIntl(<LogInForm reason={null} next={null} />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'blocked@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('This account is blocked', {}, { timeout: 3_000 })).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it('prefills the email and explains an expired session', () => {
    useSessionStore.setState({ lastEmail: 'daniel.ubani@nhs.net' });
    renderWithIntl(<LogInForm reason="session-expired" next={null} />);

    expect(screen.getByText('You’ve been logged out')).toBeTruthy();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('daniel.ubani@nhs.net');
  });
});

describe('ForgotPasswordForm', () => {
  it('starts with a way back to Log in, above the heading', () => {
    renderWithIntl(<ForgotPasswordForm />);

    const back = screen.getByRole('link', { name: 'Back to log in' });
    const heading = screen.getByRole('heading', { name: 'Reset your password' });
    expect(back.getAttribute('href')).toBe('/login');
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
