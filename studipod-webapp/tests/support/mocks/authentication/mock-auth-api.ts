import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import {
  AUTH_ERROR_CODES,
  TwoStepRequired,
  type AuthApi,
  type Candidate,
  type Session,
} from '@/features/authentication/api/contract';

/**
 * Development-only stand-in for the candidate authentication API, so every designed state
 * can be reached without a backend. Never bundled in production (see ./index.ts).
 *
 * Seeded account: daniel.ubani@nhs.net / Password123
 * - Wrong password 5 times: logging in pauses for 15 minutes.
 * - Any email starting "offline@": behaves as if the API cannot be reached.
 * - Sign-up with an existing email: "This email already has an account".
 * - Verification code: 123456 is correct; 5 wrong codes trigger "Too many tries".
 * - Forgot password with an email starting "error@": "Couldn't send the link".
 * - Reset link token "expired": "This link has expired"; any other token is valid.
 * - Google completes sign-in; Apple reports that the email already has a password.
 * - Two-step account: amara.okafor@nhs.net / Password123 asks for a code after the password.
 *   123456 (or the recovery code abcde-23456, once) finishes; 5 wrong codes pause it.
 * - The signed-in account survives a reload of the tab, as the real refresh cookie does:
 *   only the seeded account's email is kept in sessionStorage (never a token).
 */

const LOCK_AFTER_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
const CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60_000;
const ACCESS_TOKEN_TTL_MS = 15 * 60_000;
const LATENCY_MS = 700;
const SSO_LATENCY_MS = 2_500;
const CORRECT_CODE = '123456';
const EXPIRED_TOKEN = 'expired';
const CODE_LOCK_MS = 10 * 60_000;
const SIGNED_IN_KEY = 'studipod.mock.signed-in';
const TWO_STEP_EMAIL = 'amara.okafor@nhs.net';
const TWO_STEP_CODE = '123456';
const RECOVERY_CODE = 'abcde23456';
const CHALLENGE_TTL_MS = 5 * 60_000;

function storedSignedInEmail(): string | null {
  try {
    return window.sessionStorage.getItem(SIGNED_IN_KEY);
  } catch {
    return null;
  }
}

function storeSignedInEmail(email: string | null): void {
  try {
    if (email) window.sessionStorage.setItem(SIGNED_IN_KEY, email);
    else window.sessionStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // No storage: the mock session simply ends on reload.
  }
}

type Account = Candidate & { password: string };

const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

function fail(status: number, code: string, message: string, meta: Record<string, unknown> = {}) {
  return new ApiError({ status, code, message, meta, requestId: crypto.randomUUID() });
}

function networkFailure() {
  return new ApiError({
    status: 0,
    code: CLIENT_ERROR_CODES.network,
    message: 'The server could not be reached.',
  });
}

export function createMockAuthApi(): AuthApi {
  const accounts = new Map<string, Account>([
    [
      'daniel.ubani@nhs.net',
      {
        id: '0192f0c4-0000-7000-8000-000000000001',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: false,
        homeIntroSeen: false,
        // Plus, so Create group works; sign up a new account to see Free.
        plan: 'plus',
        password: 'Password123',
      },
    ],
    [
      TWO_STEP_EMAIL,
      {
        id: '0192f0c4-0000-7000-8000-000000000002',
        email: TWO_STEP_EMAIL,
        firstName: 'Amara',
        lastName: 'Okafor',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
        plan: 'free',
        password: 'Password123',
      },
    ],
  ]);
  /** Open code steps: challenge token → the account waiting for its code. */
  const challenges = new Map<string, { email: string; attempts: number }>();
  let codeFailures = 0;
  let codesLockedUntil = 0;
  let recoveryCodeUsed = false;
  const failures = new Map<string, { count: number; lockedUntil: number }>();
  const remembered = storedSignedInEmail();
  let current: Account | null = remembered ? (accounts.get(remembered) ?? null) : null;
  let codeAttempts = 0;
  let resendAvailableAt = 0;

  const key = (email: string) => email.trim().toLowerCase();

  const sessionFor = (account: Account): Session => {
    current = account;
    storeSignedInEmail(key(account.email));
    const { password: _password, ...candidate } = account;
    return {
      accessToken: `mock.${crypto.randomUUID()}`,
      accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_MS).toISOString(),
      candidate,
    };
  };

  const startVerification = () => {
    codeAttempts = 0;
    resendAvailableAt = Date.now() + RESEND_COOLDOWN_MS;
    return { resendAvailableAt: new Date(resendAvailableAt).toISOString() };
  };

  return {
    async signUp({ firstName, lastName, email, password }) {
      await delay(LATENCY_MS);
      if (key(email).startsWith('offline@')) throw networkFailure();
      if (accounts.has(key(email))) {
        throw fail(
          409,
          AUTH_ERROR_CODES.emailAlreadyRegistered,
          'This email already has an account.',
        );
      }
      const account: Account = {
        id: crypto.randomUUID(),
        email: email.trim(),
        firstName,
        lastName,
        emailVerified: false,
        onboardingCompleted: false,
        homeIntroSeen: false,
        plan: 'free',
        password,
      };
      accounts.set(key(email), account);
      startVerification();
      return sessionFor(account);
    },

    async logIn({ email, password }) {
      await delay(LATENCY_MS);
      if (key(email).startsWith('offline@')) throw networkFailure();
      if (key(email).startsWith('blocked@')) {
        throw fail(403, AUTH_ERROR_CODES.accountBlocked, 'This account is blocked.');
      }
      if (key(email).startsWith('suspended@')) {
        throw fail(403, AUTH_ERROR_CODES.accountSuspended, 'This account is suspended.');
      }
      const record = failures.get(key(email)) ?? { count: 0, lockedUntil: 0 };
      if (record.lockedUntil > Date.now()) {
        throw fail(429, AUTH_ERROR_CODES.accountLocked, 'Logging in is paused.', {
          lockedUntil: new Date(record.lockedUntil).toISOString(),
        });
      }
      const account = accounts.get(key(email));
      if (!account || account.password !== password) {
        const count = record.count + 1;
        if (count >= LOCK_AFTER_FAILURES) {
          const lockedUntil = Date.now() + LOCK_MS;
          failures.set(key(email), { count: 0, lockedUntil });
          throw fail(429, AUTH_ERROR_CODES.accountLocked, 'Logging in is paused.', {
            lockedUntil: new Date(lockedUntil).toISOString(),
          });
        }
        failures.set(key(email), { count, lockedUntil: 0 });
        throw fail(401, AUTH_ERROR_CODES.invalidCredentials, 'Email or password is incorrect.', {
          attemptsRemaining: LOCK_AFTER_FAILURES - count,
        });
      }
      failures.delete(key(email));
      if (key(email) === TWO_STEP_EMAIL) {
        const challengeToken = `mock-challenge.${crypto.randomUUID()}`;
        challenges.set(challengeToken, { email: TWO_STEP_EMAIL, attempts: 0 });
        throw new TwoStepRequired({
          challengeToken,
          expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
        });
      }
      return sessionFor(account);
    },

    async verifyTwoStep(input) {
      await delay(LATENCY_MS);
      const challenge = challenges.get(input.challengeToken);
      if (!challenge || challenge.attempts >= CODE_ATTEMPTS) {
        throw fail(401, AUTH_ERROR_CODES.twoStepChallengeInvalid, 'This log-in has expired.');
      }
      if (codesLockedUntil > Date.now()) {
        throw fail(429, AUTH_ERROR_CODES.accountLocked, 'Code checks are paused.', {
          lockedUntil: new Date(codesLockedUntil).toISOString(),
        });
      }
      challenge.attempts += 1;
      const isRight =
        'code' in input
          ? input.code === TWO_STEP_CODE
          : !recoveryCodeUsed &&
            input.recoveryCode.toLowerCase().replace(/[\s-]/g, '') === RECOVERY_CODE;
      if (!isRight) {
        codeFailures += 1;
        if (codeFailures >= LOCK_AFTER_FAILURES) {
          codeFailures = 0;
          codesLockedUntil = Date.now() + LOCK_MS;
          throw fail(429, AUTH_ERROR_CODES.accountLocked, 'Code checks are paused.', {
            lockedUntil: new Date(codesLockedUntil).toISOString(),
          });
        }
        throw fail(400, AUTH_ERROR_CODES.twoStepCodeIncorrect, 'That code isn’t right.', {
          attemptsRemaining: LOCK_AFTER_FAILURES - codeFailures,
        });
      }
      if ('recoveryCode' in input) recoveryCodeUsed = true;
      codeFailures = 0;
      challenges.delete(input.challengeToken);
      const account = accounts.get(challenge.email);
      if (!account) throw networkFailure();
      return sessionFor(account);
    },

    async logInWithProvider({ provider, signal }) {
      await delay(SSO_LATENCY_MS, signal);
      const seeded = accounts.get('daniel.ubani@nhs.net');
      if (!seeded) throw networkFailure();
      if (provider === 'apple') {
        throw fail(
          409,
          AUTH_ERROR_CODES.ssoEmailHasPassword,
          'This email already has a password.',
          {
            email: seeded.email,
          },
        );
      }
      return sessionFor(seeded);
    },

    async refresh() {
      await delay(LATENCY_MS / 2);
      if (!current) throw fail(401, 'UNAUTHENTICATED', 'Not signed in.');
      return sessionFor(current);
    },

    async renew() {
      await delay(LATENCY_MS / 2);
      if (!current) {
        useSessionStore.getState().clearSession('expired');
        throw fail(401, 'UNAUTHENTICATED', 'Not signed in.');
      }
      const session = sessionFor(current);
      useSessionStore.getState().setSession(session);
      return session;
    },

    async verifyEmail({ code }) {
      await delay(LATENCY_MS);
      if (codeAttempts >= CODE_ATTEMPTS) {
        throw fail(429, AUTH_ERROR_CODES.codeAttemptsExceeded, 'Too many tries.', {
          retryAt: new Date(Date.now() + CODE_LOCK_MS).toISOString(),
        });
      }
      if (code !== CORRECT_CODE) {
        codeAttempts += 1;
        if (codeAttempts >= CODE_ATTEMPTS) {
          throw fail(429, AUTH_ERROR_CODES.codeAttemptsExceeded, 'Too many tries.', {
            retryAt: new Date(Date.now() + CODE_LOCK_MS).toISOString(),
          });
        }
        throw fail(400, AUTH_ERROR_CODES.codeIncorrect, 'That code isn’t right.');
      }
      if (!current) throw fail(401, 'UNAUTHENTICATED', 'Not signed in.');
      const verified: Account = { ...current, emailVerified: true };
      current = verified;
      accounts.set(key(verified.email), verified);
      const { password: _password, ...candidate } = verified;
      return candidate;
    },

    async resendVerification() {
      await delay(LATENCY_MS);
      if (resendAvailableAt > Date.now()) {
        throw fail(429, AUTH_ERROR_CODES.resendTooSoon, 'Wait before resending.', {
          resendAvailableAt: new Date(resendAvailableAt).toISOString(),
        });
      }
      return startVerification();
    },

    async requestPasswordReset({ email }) {
      await delay(LATENCY_MS);
      if (key(email).startsWith('offline@')) throw networkFailure();
      if (key(email).startsWith('error@')) throw fail(500, 'SERVER_ERROR', 'Could not send.');
    },

    async validateResetToken({ token }) {
      await delay(LATENCY_MS);
      if (token === EXPIRED_TOKEN) {
        throw fail(410, AUTH_ERROR_CODES.resetLinkInvalid, 'This link has expired.');
      }
      return { email: 'daniel.ubani@nhs.net' };
    },

    async resetPassword({ token, password }) {
      await delay(LATENCY_MS);
      if (token === EXPIRED_TOKEN) {
        throw fail(410, AUTH_ERROR_CODES.resetLinkInvalid, 'This link has expired.');
      }
      const account = accounts.get('daniel.ubani@nhs.net');
      if (account) accounts.set(key(account.email), { ...account, password });
    },

    async logOut() {
      await delay(LATENCY_MS);
      current = null;
      storeSignedInEmail(null);
    },
  };
}
