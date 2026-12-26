import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadAuthApi, TwoStepRequired } from '@/features/authentication/api';
import { LogInForm } from '@/features/authentication/components/log-in-form';
import { notify, Toaster } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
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

// The dev mock's account with two-step verification on (code 123456, recovery abcde-23456).
const TWO_STEP_EMAIL = 'amara.okafor@nhs.net';
const PASSWORD = 'Password123';

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
      <Toaster />
    </NextIntlClientProvider>,
  );
}

async function reachCodeStep() {
  renderWithIntl(<LogInForm reason={null} next="/sessions" />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: TWO_STEP_EMAIL } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(
    await screen.findByRole('heading', { name: 'Enter your code' }, { timeout: 3_000 }),
  ).toBeTruthy();
}

function pasteCode(code: string) {
  const first = screen.getByLabelText('Digit 1 of 6');
  fireEvent.paste(first, { clipboardData: { getData: () => code } });
}

beforeEach(() => {
  replace.mockClear();
  push.mockClear();
  useSessionStore.setState({ session: null, lastEmail: null, ssoNotice: null });
});

afterEach(() => {
  notify.dismiss();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Logging in with two-step verification on', () => {
  it('asks for the code after the password, with no session yet, then continues', async () => {
    await reachCodeStep();
    expect(useSessionStore.getState().session).toBeNull();
    const cells = screen.getAllByRole('textbox');
    expect(cells).toHaveLength(6);
    for (const cell of cells) expect(cell.getAttribute('inputmode')).toBe('numeric');

    const verify = screen.getByRole('button', { name: 'Verify and log in' });
    expect(verify.hasAttribute('disabled')).toBe(true);
    pasteCode('123 456');
    expect(cells.map((cell) => (cell as HTMLInputElement).value).join('')).toBe('123456');
    fireEvent.click(verify);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/sessions'), { timeout: 3_000 });
    expect(useSessionStore.getState().session?.candidate.firstName).toBe('Amara');
  });

  it('says how many tries are left after a wrong code, then takes a recovery code', async () => {
    await reachCodeStep();
    pasteCode('111111');
    fireEvent.click(screen.getByRole('button', { name: 'Verify and log in' }));
    expect(await screen.findByText('That code isn’t right', {}, { timeout: 3_000 })).toBeTruthy();
    expect(screen.getByText(/You have 4 attempts left/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Use a recovery code' }));
    expect(screen.queryByLabelText('Digit 1 of 6')).toBeNull();
    fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: 'ABCDE-23456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and log in' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/sessions'), { timeout: 3_000 });
    expect(useSessionStore.getState().session?.candidate.email).toBe(TWO_STEP_EMAIL);
  });

  it('goes back to the log-in form from the code step', async () => {
    await reachCodeStep();
    fireEvent.click(screen.getByRole('button', { name: 'Back to log in' }));
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });

  it('asks for the code after Google too, and remembers the provider', async () => {
    const api = await loadAuthApi();
    const seeded = await api.logIn({
      email: 'daniel.ubani@nhs.net',
      password: PASSWORD,
      remember: true,
    });
    vi.spyOn(api, 'logInWithProvider').mockRejectedValueOnce(
      new TwoStepRequired({
        challengeToken: 'google-challenge',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      }),
    );
    const verify = vi.spyOn(api, 'verifyTwoStep').mockResolvedValueOnce(seeded);

    renderWithIntl(<LogInForm reason={null} next={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(
      await screen.findByRole('heading', { name: 'Enter your code' }, { timeout: 5_000 }),
    ).toBeTruthy();
    pasteCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Verify and log in' }));

    await waitFor(() => expect(replace).toHaveBeenCalled(), { timeout: 3_000 });
    expect(verify).toHaveBeenCalledWith({ challengeToken: 'google-challenge', code: '123456' });
    expect(useSessionStore.getState().session?.candidate.firstName).toBe('Daniel');
  });

  it('says the log-in expired and goes back to log in again', async () => {
    const api = await loadAuthApi();
    await reachCodeStep();
    // A challenge the API no longer knows: what an expired or used one looks like.
    vi.spyOn(api, 'verifyTwoStep').mockRejectedValueOnce(
      new ApiError({ status: 401, code: 'TWO_STEP_CHALLENGE_INVALID', message: 'Expired.' }),
    );
    pasteCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Verify and log in' }));
    expect(await screen.findByText('This log-in has expired')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Log in again' }));
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  });

  // Last: the pause lasts 15 minutes in the mock.
  it('pauses code checks after 5 wrong codes and counts down', async () => {
    await reachCodeStep();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      pasteCode('999999');
      fireEvent.click(screen.getByRole('button', { name: 'Verify and log in' }));
      if (attempt < 5) {
        expect(
          await screen.findByText(
            new RegExp(`You have ${5 - attempt} attempts? left`),
            {},
            { timeout: 3_000 },
          ),
        ).toBeTruthy();
      }
    }
    const toast = await screen.findByText('Code checks are paused', {}, { timeout: 3_000 });
    expect(toast).toBeTruthy();
    const button = screen.getByRole('button', { name: /^Try again in \d+:\d{2}$/ });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(within(document.body).getByText(/paused code checks for 15 minutes/)).toBeTruthy();
  });
});
