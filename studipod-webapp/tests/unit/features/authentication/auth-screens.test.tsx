import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ForgotPasswordForm } from '@/features/authentication/components/forgot-password-form';
import { LogInForm } from '@/features/authentication/components/log-in-form';
import { SignUpForm } from '@/features/authentication/components/sign-up-form';
import { notify, Toaster, TOAST_DURATION_MS } from '@/components/ui/toast';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

vi.mock('@/features/authentication/api', async (importOriginal) => {
  const { createMockAuthApi } = await import('../../../support/mocks/authentication/mock-auth-api');
  const api = createMockAuthApi();
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    loadAuthApi: () => Promise.resolve(api),
  };
});

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push }) }));

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
      <Toaster />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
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
  notify.dismiss();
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
    // A toast with both ways forward; the email stays red until it is edited.
    const toast = within(screen.getByRole('alert'));
    const email = screen.getByLabelText('Email');
    expect(email.getAttribute('aria-invalid')).toBe('true');

    fireEvent.click(toast.getByRole('button', { name: 'Reset password' }));
    expect(push).toHaveBeenCalledWith('/forgot-password');

    fireEvent.change(email, { target: { value: 'daniel@example.com' } });
    expect(email.getAttribute('aria-invalid')).not.toBe('true');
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
  it('puts Forgot password under the password, beside Remember me', () => {
    renderWithIntl(<LogInForm reason={null} next={null} />);

    const forgot = screen.getByRole('link', { name: 'Forgot password?' });
    const keep = screen.getByLabelText('Remember me for 30 days');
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
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();

    // Both fields stay red until one is edited.
    const password = screen.getByLabelText('Password', { exact: true });
    expect(password.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(password, { target: { value: 'nope12345' } });
    expect(password.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('clears the red email and password on its own when the toast’s time is up', async () => {
    // A clock that runs normally but can be moved forward.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderWithIntl(<LogInForm reason={null} next={null} />);
      const password = screen.getByLabelText('Password', { exact: true });
      fireEvent.change(screen.getByLabelText('Email'), {
        target: { value: 'daniel.ubani@nhs.net' },
      });
      fireEvent.change(password, { target: { value: 'nope1234' } });
      fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
      await screen.findByText('Email or password is incorrect', {}, { timeout: 3_000 });
      expect(password.getAttribute('aria-invalid')).toBe('true');

      act(() => vi.advanceTimersByTime(TOAST_DURATION_MS.danger));
      expect(password.getAttribute('aria-invalid')).not.toBe('true');
    } finally {
      vi.useRealTimers();
    }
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

  it('prefills the email and explains an expired session', async () => {
    useSessionStore.setState({ lastEmail: 'daniel.ubani@nhs.net' });
    renderWithIntl(<LogInForm reason="session-expired" next={null} />);

    expect(await screen.findByText('You’ve been logged out')).toBeTruthy();
    expect(screen.getByRole('status')).toBeTruthy();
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
    expect(screen.getByLabelText('Email').getAttribute('placeholder')).toBe(
      'Enter your email address',
    );
  });

  it('counts down the 10 minutes the link works for, then says it has expired', async () => {
    // A clock that runs normally but can be moved forward.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderWithIntl(<ForgotPasswordForm />);
      fireEvent.change(screen.getByLabelText('Email'), {
        target: { value: 'daniel.ubani@nhs.net' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

      expect(
        await screen.findByRole('heading', { name: 'Check your inbox' }, { timeout: 3_000 }),
      ).toBeTruthy();
      expect(screen.getByText(/It works once and expires in 10 minutes\./)).toBeTruthy();
      const timer = screen.getByRole('timer');
      await waitFor(() => expect(timer.textContent).toMatch(/^Link expires in (10:00|9:5\d)$/));
      expect(screen.getByText('No email? Check spam or')).toBeTruthy();

      act(() => vi.advanceTimersByTime(10 * 60_000));
      expect(screen.getByRole('timer').textContent).toBe(
        'This link has expired. Send a new one below.',
      );

      // Sending it again starts a new link and a new countdown.
      fireEvent.click(screen.getByRole('button', { name: 'send it again' }));
      await waitFor(() =>
        expect(screen.getByRole('timer').textContent).toMatch(/^Link expires in (10:00|9:5\d)$/),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Sign-in details never go into the address', () => {
  // Submitted before the page finishes loading, a form falls back to the browser's own
  // submit: with POST the details travel in the request body, not in the URL and history.
  it.each([
    ['Log in', () => <LogInForm reason={null} next={null} />, 'Email'],
    ['Create account', () => <SignUpForm />, 'Email'],
    ['Forgot password', () => <ForgotPasswordForm />, 'Email'],
  ])('%s posts its form', (_name, ui, field) => {
    renderWithIntl(ui());
    expect(screen.getByLabelText(field).closest('form')?.getAttribute('method')).toBe('post');
  });
});
