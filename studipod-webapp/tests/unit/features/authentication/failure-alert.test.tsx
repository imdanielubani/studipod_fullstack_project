import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { notify, Toaster } from '@/components/ui/toast';

import { FailureAlert } from '@/features/authentication/components/failure-alert';
import type { AuthFailure } from '@/features/authentication/lib/errors';
import { messages } from '@/i18n/messages';

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
      <Toaster />
    </NextIntlClientProvider>,
  );
}

const ssoFailed = (reason?: string): AuthFailure => ({
  kind: 'code',
  code: 'SSO_FAILED',
  meta: reason ? { reason } : {},
});

describe('FailureAlert for a refused Google / Apple sign-in', () => {
  it('explains that Google didn’t share the email, with a retry', () => {
    const onRetry = vi.fn();
    renderWithIntl(
      <FailureAlert failure={ssoFailed('NO_EMAIL')} provider="google" onRetry={onRetry} />,
    );

    expect(screen.getByText('Google sign-in didn’t go through')).toBeTruthy();
    expect(
      screen.getByText(
        'Google didn’t share your email address with StudiPod. Try again and allow access to your email, or log in with your email and password.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Something went wrong')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('explains an unverified Apple email', () => {
    renderWithIntl(<FailureAlert failure={ssoFailed('EMAIL_NOT_VERIFIED')} provider="apple" />);

    expect(screen.getByText('Apple sign-in didn’t go through')).toBeTruthy();
    expect(
      screen.getByText(
        'Your Apple email address isn’t verified yet. Verify it with Apple and try again, or log in with your email and password.',
      ),
    ).toBeTruthy();
  });

  it('falls back to a plain “couldn’t confirm” for any other reason', () => {
    renderWithIntl(<FailureAlert failure={ssoFailed('INVALID_TOKEN')} provider="google" />);

    expect(
      screen.getByText(
        'We couldn’t confirm your Google sign-in. Try again, or log in with your email and password.',
      ),
    ).toBeTruthy();
  });

  it('says something went wrong on our end, with Try again and a support link', () => {
    const onRetry = vi.fn();
    renderWithIntl(
      <FailureAlert failure={{ kind: 'server' }} provider="google" onRetry={onRetry} />,
    );

    expect(screen.getByText('Something went wrong on our end')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'contact support' }).getAttribute('href')).toBe('/how-it-works#help');
  });

  it('offers Contact support, not Try again, to a blocked account', () => {
    renderWithIntl(
      <FailureAlert
        failure={{ kind: 'code', code: 'ACCOUNT_BLOCKED', meta: {} }}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText('This account is blocked')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe('/how-it-works#help');
  });

  it('shows a short error reference on a server error', () => {
    renderWithIntl(<FailureAlert failure={{ kind: 'server', reference: '2F4A9C1E' }} />);

    expect(screen.getByText('Error reference: 2F4A9C1E')).toBeTruthy();
  });
});

describe('FailureAlert as a toast', () => {
  afterEach(() => {
    notify.dismiss();
  });

  it('shows no connection as a toast that offers Try again', async () => {
    const onRetry = vi.fn();
    renderWithIntl(<FailureAlert failure={{ kind: 'network' }} onRetry={onRetry} />);

    const toast = await screen.findByRole('alert');
    expect(toast.textContent).toContain('We can’t connect to StudiPod');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows a closed Apple pop-up as a quiet toast', async () => {
    renderWithIntl(
      <FailureAlert
        failure={{ kind: 'code', code: 'SSO_CANCELLED', meta: { provider: 'apple' } }}
      />,
    );

    const toast = await screen.findByRole('status');
    expect(toast.textContent).toContain('Apple');
  });
});
