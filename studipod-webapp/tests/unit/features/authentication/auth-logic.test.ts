import { describe, expect, it } from 'vitest';

import { afterLogInPath, safeNextPath } from '@/constants/routes';
import { AUTH_ERROR_CODES } from '@/features/authentication/api/contract';
import { createMockAuthApi } from '../../../support/mocks/authentication/mock-auth-api';
import {
  assessPassword,
  checkPasswordRules,
  meetsPasswordRules,
  passwordStrength,
} from '@/features/authentication/lib/password';
import {
  logInSchema,
  resetPasswordSchema,
  signUpSchema,
} from '@/features/authentication/schemas/auth-schemas';
import { formatMinutesSeconds } from '@/hooks/use-countdown';
import { ApiError } from '@/lib/api/api-error';

const SEEDED = { email: 'daniel.ubani@nhs.net', password: 'Password123' };

async function rejectionOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error: unknown) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
}

describe('password rules', () => {
  it('requires 8+ characters, a letter, a number and a special character', () => {
    expect(checkPasswordRules('abc12')).toEqual({
      length: false,
      letter: true,
      number: true,
      special: false,
    });
    expect(checkPasswordRules('abc 12345').special).toBe(false);
    expect(meetsPasswordRules('password')).toBe(false);
    expect(meetsPasswordRules('12345678!')).toBe(false);
    expect(meetsPasswordRules('Practise2026')).toBe(false);
    expect(meetsPasswordRules('Practise2026!')).toBe(true);
    expect(meetsPasswordRules('Practise2026£')).toBe(true);
  });

  it('rates strength from too weak to strong', () => {
    expect(passwordStrength('abc123')).toBe(1);
    expect(passwordStrength('Practise2026')).toBe(1);
    expect(passwordStrength('sunflower7!')).toBe(2);
    expect(passwordStrength('Practise2026!')).toBe(3);
    expect(passwordStrength('Tr0ub4dor&3x!')).toBe(4);
    expect(passwordStrength('correct horse battery 9!')).toBe(4);
  });

  it('rates common passwords as too weak, even with look-alike swaps', () => {
    expect(assessPassword('Password123!')).toEqual({ score: 1, hint: 'common' });
    expect(assessPassword('P@ssw0rd1!')).toEqual({ score: 1, hint: 'common' });
    expect(assessPassword('2026Welcome!')).toEqual({ score: 1, hint: 'common' });
  });

  it('marks down repeats, sequences and keyboard runs', () => {
    expect(assessPassword('mnopqrs1!')).toEqual({ score: 1, hint: 'pattern' });
    expect(assessPassword('Qwerty7Plum!')).toMatchObject({ hint: 'pattern' });
    expect(assessPassword('Plum0000tree!')).toMatchObject({ hint: 'pattern' });
  });

  it('marks down passwords built from the candidate’s name or email', () => {
    const context = ['Amara', 'Okafor', 'amara.okafor@example.com'];
    expect(assessPassword('Okafor2026!x?', context)).toEqual({ score: 2, hint: 'personal' });
    expect(assessPassword('Okafor2026!x?')).toEqual({ score: 4, hint: null });
  });

  it('suggests the next improvement until the password is strong', () => {
    expect(assessPassword('sunflower7!').hint).toBe('longer');
    expect(assessPassword('sunflowerfield7!').hint).toBe('capitals');
    expect(assessPassword('Practise2026!').hint).toBe('longer');
    expect(assessPassword('abc')).toEqual({ score: 1, hint: null });
  });
});

describe('form schemas', () => {
  it('reports each sign-up problem with its message key', () => {
    const result = signUpSchema.safeParse({
      firstName: ' ',
      lastName: 'Ubani',
      email: 'daniel.ubani@nhs',
      password: 'abc12',
      acceptedTerms: false,
    });
    expect(result.success).toBe(false);
    const messages = Object.fromEntries(
      (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
    );
    expect(messages).toEqual({
      firstName: 'SignUp.firstNameRequired',
      email: 'Common.emailInvalid',
      password: 'password-rules',
      acceptedTerms: 'SignUp.termsRequired',
    });
  });

  it('asks for a password before checking its rules', () => {
    const result = signUpSchema.safeParse({
      firstName: 'Daniel',
      lastName: 'Ubani',
      email: 'daniel.ubani@nhs.net',
      password: '',
      acceptedTerms: true,
    });
    expect(result.error?.issues[0]?.message).toBe('Common.newPasswordRequired');
  });

  it('asks for an email before checking its format', () => {
    const result = signUpSchema.safeParse({
      firstName: 'Daniel',
      lastName: 'Ubani',
      email: '  ',
      password: 'Password123!x',
      acceptedTerms: true,
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['Common.emailRequired']);
  });

  it('requires a password to log in', () => {
    const result = logInSchema.safeParse({ email: SEEDED.email, password: '', remember: true });
    expect(result.error?.issues[0]?.message).toBe('Common.passwordRequired');
  });

  it('flags mismatched new passwords on the confirmation field', () => {
    const result = resetPasswordSchema.safeParse({
      password: 'Practise2026!',
      confirmPassword: 'Practise2025!',
      logOutOtherDevices: true,
    });
    expect(result.error?.issues[0]).toMatchObject({
      path: ['confirmPassword'],
      message: 'Reset.mismatch',
    });
  });
});

describe('safeNextPath', () => {
  it('accepts same-site paths only', () => {
    expect(safeNextPath('/sessions?tab=upcoming')).toBe('/sessions?tab=upcoming');
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('/\\evil.example')).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it('refuses paths the browser would resolve to another site', () => {
    expect(safeNextPath('/\t/evil.example')).toBeNull();
    expect(safeNextPath('/\n/evil.example')).toBeNull();
    expect(safeNextPath('/\r/evil.example')).toBeNull();
    // Still percent-encoded, so it stays a path on this site.
    const encoded = safeNextPath('/%09/evil.example');
    expect(new URL(encoded ?? '', 'http://localhost').host).toBe('localhost');
  });
});

describe('afterLogInPath', () => {
  it('sends candidates to onboarding until their profile set-up is done', () => {
    expect(afterLogInPath({ onboardingCompleted: false }, '/sessions')).toBe('/onboarding');
    expect(afterLogInPath({ onboardingCompleted: true }, '/sessions')).toBe('/sessions');
    expect(afterLogInPath({ onboardingCompleted: true }, 'https://evil.example')).toBe('/home');
    expect(afterLogInPath({ onboardingCompleted: true }, null)).toBe('/home');
  });
});

describe('formatMinutesSeconds', () => {
  it('formats countdowns as M:SS', () => {
    expect(formatMinutesSeconds(892)).toBe('14:52');
    expect(formatMinutesSeconds(42)).toBe('0:42');
    expect(formatMinutesSeconds(0)).toBe('0:00');
  });
});

describe('mock authentication API', () => {
  it('counts down attempts, then pauses logging in', async () => {
    const api = createMockAuthApi();
    const wrong = { email: SEEDED.email, password: 'nope1234', remember: true };

    const first = await rejectionOf(api.logIn(wrong));
    expect(first.code).toBe(AUTH_ERROR_CODES.invalidCredentials);
    expect(first.meta.attemptsRemaining).toBe(4);

    for (let attempt = 2; attempt <= 4; attempt += 1) await rejectionOf(api.logIn(wrong));
    const locked = await rejectionOf(api.logIn(wrong));
    expect(locked.code).toBe(AUTH_ERROR_CODES.accountLocked);

    const stillLocked = await rejectionOf(api.logIn({ ...SEEDED, remember: true }));
    expect(stillLocked.code).toBe(AUTH_ERROR_CODES.accountLocked);
  }, 15_000);

  it('rejects a second account for the same email', async () => {
    const api = createMockAuthApi();
    const error = await rejectionOf(
      api.signUp({
        firstName: 'D',
        lastName: 'U',
        email: SEEDED.email,
        password: 'Practise2026',
        acceptedTerms: true,
      }),
    );
    expect(error.code).toBe(AUTH_ERROR_CODES.emailAlreadyRegistered);
  });

  it('verifies the email with the right code after sign-up', async () => {
    const api = createMockAuthApi();
    await api.signUp({
      firstName: 'Amara',
      lastName: 'Okafor',
      email: 'amara@example.com',
      password: 'Practise2026',
      acceptedTerms: true,
    });
    expect((await rejectionOf(api.verifyEmail({ code: '111111' }))).code).toBe(
      AUTH_ERROR_CODES.codeIncorrect,
    );
    await expect(api.verifyEmail({ code: '123456' })).resolves.toMatchObject({
      emailVerified: true,
    });
  });

  it('reports an expired reset link', async () => {
    const api = createMockAuthApi();
    expect((await rejectionOf(api.validateResetToken({ token: 'expired' }))).code).toBe(
      AUTH_ERROR_CODES.resetLinkInvalid,
    );
    await expect(api.validateResetToken({ token: 'abc' })).resolves.toEqual({
      email: SEEDED.email,
    });
  });

  it('refuses blocked and suspended accounts', async () => {
    const api = createMockAuthApi();
    const blocked = await rejectionOf(
      api.logIn({ email: 'blocked@example.com', password: SEEDED.password, remember: true }),
    );
    expect(blocked.code).toBe(AUTH_ERROR_CODES.accountBlocked);
    const suspended = await rejectionOf(
      api.logIn({ email: 'suspended@example.com', password: SEEDED.password, remember: true }),
    );
    expect(suspended.code).toBe(AUTH_ERROR_CODES.accountSuspended);
  });
});
