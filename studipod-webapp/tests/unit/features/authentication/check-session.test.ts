import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as AuthApiModule from '@/features/authentication/api';
import type { AuthApi, Session } from '@/features/authentication/api';
import { checkSession } from '@/features/authentication/api/check-session';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

const refresh = vi.fn<AuthApi['refresh']>();
vi.mock('@/features/authentication/api', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthApiModule>()),
  loadAuthApi: () => Promise.resolve({ refresh } as unknown as AuthApi),
}));

const SESSION: Session = {
  accessToken: 'token',
  accessTokenExpiresAt: '2026-12-02T10:15:00.000Z',
  candidate: {
    id: 'c1',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    emailVerified: true,
    onboardingCompleted: false,
    homeIntroSeen: true,
  },
};

const apiError = (status: number, code: string) => new ApiError({ status, code, message: code });

beforeEach(() => {
  refresh.mockReset();
  useSessionStore.setState({ session: null });
});

describe('checkSession', () => {
  it('restores the session from the refresh cookie and keeps it in memory', async () => {
    refresh.mockResolvedValue(SESSION);
    const signal = new AbortController().signal;

    await expect(checkSession(signal)).resolves.toEqual(SESSION);
    expect(refresh).toHaveBeenCalledWith({ signal });
    expect(useSessionStore.getState().session).toEqual(SESSION);
  });

  it.each([
    ['no session', apiError(401, 'UNAUTHENTICATED')],
    ['a refused origin', apiError(403, 'FORBIDDEN')],
    ['a build without candidate authentication', apiError(503, 'AUTH_UNAVAILABLE')],
  ])('answers signed out for %s', async (_, error) => {
    useSessionStore.setState({ session: SESSION });
    refresh.mockRejectedValue(error);

    await expect(checkSession(new AbortController().signal)).resolves.toBeNull();
    expect(useSessionStore.getState().session).toBeNull();
  });

  it.each([
    ['no connection', apiError(0, 'NETWORK_ERROR')],
    ['a timeout', apiError(0, 'REQUEST_TIMEOUT')],
    ['a server error', apiError(500, 'INTERNAL_ERROR')],
    ['rate limiting', apiError(429, 'RATE_LIMITED')],
    ['an unexpected failure', new TypeError('boom')],
  ])('rejects on %s so the splash retries', async (_, error) => {
    refresh.mockRejectedValue(error);
    await expect(checkSession(new AbortController().signal)).rejects.toBe(error);
  });
});
