import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isTwoStepRequired, type Session } from '@/features/authentication/api/contract';
import { createHttpAuthApi } from '@/features/authentication/api/http-auth-api';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

const BASE = 'http://api.test/api/v1';

const CANDIDATE = {
  id: 'c1',
  email: 'amara.okafor@example.com',
  firstName: 'Amara',
  lastName: 'Okafor',
  emailVerified: false,
  onboardingCompleted: false,
  homeIntroSeen: true,
  plan: 'free' as const,
};
const session = (accessToken: string): Session => ({
  accessToken,
  accessTokenExpiresAt: '2026-12-02T10:15:00.000Z',
  candidate: CANDIDATE,
});

const popups = {
  google: vi.fn<(signal?: AbortSignal) => Promise<string>>(),
  apple: vi.fn<(signal?: AbortSignal) => Promise<string>>(),
  prepare: vi.fn(),
};

type Reply = { status: number; body?: unknown };

function serve(...replies: Reply[]) {
  const fetch = vi.fn(() => {
    const reply = replies.shift() ?? { status: 500 };
    return Promise.resolve(
      new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
      }),
    );
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function sent(fetch: ReturnType<typeof serve>, index: number) {
  const [url, init] = (fetch.mock.calls[index] ?? []) as unknown as [string, RequestInit];
  const headers = init.headers as Record<string, string>;
  return {
    url,
    body: init.body ? (JSON.parse(String(init.body)) as unknown) : undefined,
    authorization: headers.Authorization,
    credentials: init.credentials,
  };
}

const api = () => createHttpAuthApi(BASE, popups);

beforeEach(() => {
  useSessionStore.setState({ session: null });
  popups.google.mockReset();
  popups.apple.mockReset();
  popups.prepare.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createHttpAuthApi', () => {
  it('signs up and logs in through the candidate routes with cookies', async () => {
    const fetch = serve(
      { status: 201, body: { data: session('a1') } },
      {
        status: 200,
        body: { data: session('a2') },
      },
    );
    const input = {
      firstName: 'Amara',
      lastName: 'Okafor',
      email: 'amara.okafor@example.com',
      password: 'Harbour#Lantern92',
      acceptedTerms: true as const,
    };
    await expect(api().signUp(input)).resolves.toEqual(session('a1'));
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/auth/sign-up`,
      body: input,
      credentials: 'include',
    });

    await api().logIn({ email: input.email, password: input.password, remember: false });
    expect(sent(fetch, 1)).toMatchObject({
      url: `${BASE}/auth/log-in`,
      body: { email: input.email, password: input.password, remember: false },
    });
  });

  it('passes the backend error code and meta to the screens', async () => {
    serve({
      status: 401,
      body: {
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Email or password is incorrect.',
          meta: { attemptsRemaining: 3 },
        },
      },
    });
    const error = await api()
      .logIn({ email: 'a@b.c', password: 'x', remember: true })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS', meta: { attemptsRemaining: 3 } });
  });

  it('sends the in-memory access token to routes that need it', async () => {
    useSessionStore.setState({ session: session('current') });
    const fetch = serve({ status: 200, body: { data: { ...CANDIDATE, emailVerified: true } } });
    await expect(api().verifyEmail({ code: '042917' })).resolves.toMatchObject({
      emailVerified: true,
    });
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/auth/email/verify`,
      body: { code: '042917' },
      authorization: 'Bearer current',
    });
  });

  it('refreshes once and retries when the access token has expired', async () => {
    useSessionStore.setState({ session: session('expired') });
    const fetch = serve(
      { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } },
      { status: 200, body: { data: session('fresh') } },
      { status: 200, body: { data: { resendAvailableAt: '2026-12-02T10:16:00.000Z' } } },
    );
    await expect(api().resendVerification()).resolves.toEqual({
      resendAvailableAt: '2026-12-02T10:16:00.000Z',
    });
    expect(sent(fetch, 1).url).toBe(`${BASE}/auth/refresh`);
    expect(sent(fetch, 2).authorization).toBe('Bearer fresh');
    expect(useSessionStore.getState().session?.accessToken).toBe('fresh');
  });

  it('stops at Log in when the refresh is refused too', async () => {
    useSessionStore.setState({ session: session('expired') });
    serve(
      { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } },
      { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } },
    );
    await expect(api().resendVerification()).rejects.toMatchObject({ status: 401 });
  });

  it('handles the routes that answer without a body', async () => {
    useSessionStore.setState({ session: session('current') });
    const fetch = serve({ status: 202 }, { status: 204 }, { status: 204 });
    await expect(api().requestPasswordReset({ email: 'a@b.c' })).resolves.toBeUndefined();
    await expect(
      api().resetPassword({ token: 't', password: 'Copper!Meadow47', logOutOtherDevices: true }),
    ).resolves.toBeUndefined();
    await expect(api().logOut({ allDevices: true })).resolves.toBeUndefined();
    expect(sent(fetch, 2)).toMatchObject({
      url: `${BASE}/auth/log-out`,
      body: { allDevices: true },
      authorization: 'Bearer current',
    });
  });

  it('validates a reset link', async () => {
    serve({ status: 200, body: { data: { email: 'amara.okafor@example.com' } } });
    await expect(api().validateResetToken({ token: 't' })).resolves.toEqual({
      email: 'amara.okafor@example.com',
    });
  });

  it("logs in with Google: Google's code goes to the API, which starts the session", async () => {
    popups.google.mockResolvedValue('google-code');
    const fetch = serve({ status: 200, body: { data: session('sso') } });
    await expect(
      api().logInWithProvider({ provider: 'google', signal: new AbortController().signal }),
    ).resolves.toEqual(session('sso'));
    expect(popups.google).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(popups.apple).not.toHaveBeenCalled();
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/auth/oauth/google`,
      body: { code: 'google-code' },
      credentials: 'include',
    });
  });

  it('logs in with Apple: the Firebase token goes to the API', async () => {
    popups.apple.mockResolvedValue('firebase-id-token');
    const fetch = serve({ status: 200, body: { data: session('sso') } });
    await expect(
      api().logInWithProvider({ provider: 'apple', signal: new AbortController().signal }),
    ).resolves.toEqual(session('sso'));
    expect(popups.google).not.toHaveBeenCalled();
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/auth/oauth/firebase`,
      body: { idToken: 'firebase-id-token' },
      credentials: 'include',
    });
  });

  it('sends nothing when the candidate cancelled while the pop-up was open', async () => {
    const controller = new AbortController();
    popups.google.mockImplementation(() => {
      controller.abort();
      return Promise.resolve('late-code');
    });
    const fetch = serve();
    await expect(
      api().logInWithProvider({ provider: 'google', signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('gets the provider pop-ups ready on request', () => {
    api().prepareProviders?.();
    expect(popups.prepare).toHaveBeenCalledTimes(1);
  });

  it('passes on "this email already has a password" with the email', async () => {
    popups.apple.mockResolvedValue('firebase-id-token');
    serve({
      status: 409,
      body: {
        error: {
          code: 'SSO_EMAIL_HAS_PASSWORD',
          message: 'x',
          meta: { email: 'amara.okafor@example.com' },
        },
      },
    });
    await expect(
      api().logInWithProvider({ provider: 'apple', signal: new AbortController().signal }),
    ).rejects.toMatchObject({
      code: 'SSO_EMAIL_HAS_PASSWORD',
      meta: { email: 'amara.okafor@example.com' },
    });
  });

  it('does not call the API when the pop-up was closed', async () => {
    popups.google.mockRejectedValue(
      new ApiError({ status: 400, code: 'SSO_CANCELLED', message: 'closed' }),
    );
    const fetch = serve();
    await expect(
      api().logInWithProvider({ provider: 'google', signal: new AbortController().signal }),
    ).rejects.toMatchObject({ code: 'SSO_CANCELLED' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads homeIntroSeen from the account, and treats an API without it as seen', async () => {
    const { homeIntroSeen: _omitted, ...withoutFlag } = CANDIDATE;
    serve(
      {
        status: 200,
        body: { data: { ...session('a1'), candidate: { ...CANDIDATE, homeIntroSeen: false } } },
      },
      { status: 200, body: { data: { ...session('a2'), candidate: withoutFlag } } },
    );
    const logIn = () =>
      api().logIn({ email: CANDIDATE.email, password: 'Harbour#Lantern92', remember: false });

    expect((await logIn()).candidate.homeIntroSeen).toBe(false);
    expect((await logIn()).candidate.homeIntroSeen).toBe(true);
  });

  it('turns a two-step answer into TwoStepRequired, then verifies the code with cookies', async () => {
    const challenge = {
      twoStepRequired: true,
      challengeToken: 'challenge-1',
      expiresAt: '2026-12-02T10:05:00.000Z',
    };
    const fetch = serve(
      { status: 200, body: { data: challenge } },
      { status: 200, body: { data: session('a3') } },
    );
    const failure = await api()
      .logIn({ email: 'amara.okafor@example.com', password: 'Harbour#Lantern92', remember: true })
      .catch((error: unknown) => error);
    expect(isTwoStepRequired(failure)).toBe(true);
    expect(isTwoStepRequired(failure) && failure.challenge).toEqual({
      challengeToken: 'challenge-1',
      expiresAt: '2026-12-02T10:05:00.000Z',
    });

    await expect(
      api().verifyTwoStep({ challengeToken: 'challenge-1', recoveryCode: 'abcde-23456' }),
    ).resolves.toEqual(session('a3'));
    expect(sent(fetch, 1)).toMatchObject({
      url: `${BASE}/auth/two-step/verify`,
      body: { challengeToken: 'challenge-1', recoveryCode: 'abcde-23456' },
      credentials: 'include',
    });
  });
});
