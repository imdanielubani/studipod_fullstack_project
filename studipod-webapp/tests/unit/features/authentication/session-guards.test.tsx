import { act, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Session } from '@/features/authentication/api/contract';
import { renewSession } from '@/features/authentication/api/session-request';
import { GuestOnly } from '@/features/authentication/components/guest-only';
import { logInPathFor, SessionGate } from '@/features/authentication/components/session-gate';
import { errorReference } from '@/features/authentication/lib/errors';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/messages',
}));

const checkSession = vi.fn<(signal: AbortSignal) => Promise<Session | null>>();
vi.mock('@/features/authentication/api/check-session', () => ({
  checkSession: (signal: AbortSignal) => checkSession(signal),
}));

const refresh = vi.fn<() => Promise<Session>>();
vi.mock('@/features/authentication/api', () => ({
  loadAuthApi: () => Promise.resolve({ refresh, renew: vi.fn(() => new Promise(() => {})) }),
}));

const CANDIDATE = {
  id: 'c1',
  email: 'daniel.ubani@nhs.net',
  firstName: 'Daniel',
  lastName: 'Ubani',
  emailVerified: true,
  onboardingCompleted: true,
  homeIntroSeen: true,
};
const SESSION: Session = {
  accessToken: 'token-1',
  accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  candidate: CANDIDATE,
};

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  replace.mockClear();
  checkSession.mockReset();
  refresh.mockReset();
  useSessionStore.setState({ session: null, endReason: null, endings: 0 });
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('logInPathFor', () => {
  it('comes back to the page, and says when the session expired', () => {
    expect(logInPathFor('/messages?preview=invite', false)).toBe(
      '/login?next=%2Fmessages%3Fpreview%3Dinvite',
    );
    expect(logInPathFor('/home', true)).toBe('/login?reason=session-expired&next=%2Fhome');
    expect(logInPathFor('/', false)).toBe('/login');
  });
});

describe('SessionGate', () => {
  it('shows the page straight away when signed in', () => {
    useSessionStore.setState({ session: SESSION });
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(screen.getByText('Inbox')).toBeTruthy();
    expect(checkSession).not.toHaveBeenCalled();
  });

  it('sends a signed-out visitor to Log in, coming back here afterwards', async () => {
    checkSession.mockResolvedValue(null);
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(screen.queryByText('Inbox')).toBeNull();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=%2Fmessages'));
  });

  it('restores the session after a reload and shows the page', async () => {
    checkSession.mockImplementation(() => {
      useSessionStore.getState().setSession(SESSION);
      return Promise.resolve(SESSION);
    });
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(await screen.findByText('Inbox')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows the splash while restoring on the first open in a tab', () => {
    checkSession.mockImplementation(() => new Promise(() => {}));
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(screen.getByText('Practise for your exam with the right partner.')).toBeTruthy();
  });

  it('restores quietly, without the splash, on a reload of a tab that already opened', async () => {
    window.sessionStorage.setItem('studipod.app.launched', '1');
    let finish: (session: Session) => void = () => {};
    checkSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = (session) => {
            useSessionStore.getState().setSession(session);
            resolve(session);
          };
        }),
    );
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(screen.queryByText('Practise for your exam with the right partner.')).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => finish(SESSION));
    expect(await screen.findByText('Inbox')).toBeTruthy();
  });

  it('remembers the tab has opened once a session shows the page', () => {
    useSessionStore.setState({ session: SESSION });
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    expect(window.sessionStorage.getItem('studipod.app.launched')).toBe('1');
  });

  it('says the session expired when it ends while the page is open', async () => {
    useSessionStore.setState({ session: SESSION });
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    act(() => useSessionStore.getState().clearSession('expired'));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/login?reason=session-expired&next=%2Fmessages'),
    );
    expect(screen.queryByText('Inbox')).toBeNull();
  });

  it('leaves logging out to the log-out flow', () => {
    useSessionStore.setState({ session: SESSION });
    renderWithIntl(
      <SessionGate>
        <p>Inbox</p>
      </SessionGate>,
    );
    act(() => useSessionStore.getState().clearSession('log-out'));
    expect(replace).not.toHaveBeenCalled();
    expect(checkSession).not.toHaveBeenCalled();
  });
});

describe('GuestOnly', () => {
  it('sends someone already signed in on to Home', () => {
    useSessionStore.setState({ session: SESSION });
    renderWithIntl(
      <GuestOnly>
        <p>Log in form</p>
      </GuestOnly>,
    );
    expect(replace).toHaveBeenCalledWith('/home');
  });

  it('lets a signed-out visitor carry on', async () => {
    refresh.mockRejectedValue(new Error('401'));
    renderWithIntl(
      <GuestOnly>
        <p>Log in form</p>
      </GuestOnly>,
    );
    expect(screen.getByText('Log in form')).toBeTruthy();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
  });

  it('never undoes a log in that finishes while its check is on the way', async () => {
    let answer: (session: Session) => void = () => undefined;
    refresh.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    renderWithIntl(
      <GuestOnly>
        <p>Log in form</p>
      </GuestOnly>,
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    act(() => useSessionStore.getState().setSession({ ...SESSION, accessToken: 'fresh' }));
    await act(async () => answer(SESSION));
    expect(useSessionStore.getState().session?.accessToken).toBe('fresh');
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('renewSession', () => {
  it('shares one refresh between requests that need it at the same moment', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ data: SESSION }), { status: 200 })),
    );
    vi.stubGlobal('fetch', fetch);

    const [first, second] = await Promise.all([
      renewSession('http://api.test'),
      renewSession('http://api.test'),
    ]);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(useSessionStore.getState().session?.accessToken).toBe('token-1');
  });

  it('ends the session as expired when the refresh is refused', async () => {
    useSessionStore.setState({ session: SESSION });
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Signed out.' } }),
            { status: 401 },
          ),
        ),
      ),
    );

    await expect(renewSession('http://api.test')).rejects.toBeTruthy();
    expect(useSessionStore.getState().session).toBeNull();
    expect(useSessionStore.getState().endReason).toBe('expired');
  });
});

describe('errorReference', () => {
  it('turns a request ID into a short code for support', () => {
    expect(errorReference('2f4a9c1e-77b0-4d2e-9a10-5c3b8e0f1a22')).toBe('2F4A9C1E');
    expect(errorReference(undefined)).toBeUndefined();
  });
});
