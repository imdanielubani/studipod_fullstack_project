import { describe, expect, it } from 'vitest';

import {
  forgotPasswordSchema,
  passwordRuleChecks,
  setPasswordSchema,
  signInSchema,
  verificationCodeSchema,
} from './auth-schemas';

function firstMessage(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : (result.error?.issues[0]?.message ?? null);
}

describe('signInSchema', () => {
  it('trims the email and accepts any valid domain (the backend decides access)', () => {
    const result = signInSchema.safeParse({ email: ' chiamaka@gmail.com ', password: 'x' });
    expect(result.success && result.data.email).toBe('chiamaka@gmail.com');
  });

  it('rejects a malformed email with the designed message', () => {
    const result = signInSchema.safeParse({ email: 'daniel.ubani@studipod', password: 'x' });
    expect(firstMessage(result)).toBe('Enter a valid email address');
  });

  it('requires a password', () => {
    const result = signInSchema.safeParse({ email: 'a@studipod.com', password: '' });
    expect(firstMessage(result)).toBe('Enter your password');
  });
});

describe('forgotPasswordSchema', () => {
  it('only accepts StudiPod work emails', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'daniel@studipod.com' }).success).toBe(true);
    expect(firstMessage(forgotPasswordSchema.safeParse({ email: 'daniel.ubani@gmail.com' }))).toBe(
      'Use your StudiPod work email (ending @studipod.com).',
    );
  });
});

describe('verificationCodeSchema', () => {
  it('accepts exactly six digits', () => {
    expect(verificationCodeSchema.safeParse('123456').success).toBe(true);
    expect(verificationCodeSchema.safeParse('12345').success).toBe(false);
    expect(verificationCodeSchema.safeParse('12345a').success).toBe(false);
  });
});

describe('setPasswordSchema', () => {
  it('reports mismatched confirmation on the confirm field', () => {
    const result = setPasswordSchema.safeParse({
      password: 'A long new phrase!',
      confirmPassword: 'A long new phras!',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['confirmPassword']);
    expect(firstMessage(result)).toBe('These passwords don’t match.');
  });

  it('enforces the 12-character minimum', () => {
    const result = setPasswordSchema.safeParse({ password: 'short', confirmPassword: 'short' });
    expect(firstMessage(result)).toBe('Use at least 12 characters.');
  });
});

describe('setPasswordSchema character rules', () => {
  it('requires an uppercase letter', () => {
    const result = setPasswordSchema.safeParse({
      password: 'a calm river at dawn!',
      confirmPassword: 'a calm river at dawn!',
    });
    expect(firstMessage(result)).toBe('Include at least one uppercase letter.');
  });

  it('requires a special character', () => {
    const result = setPasswordSchema.safeParse({
      password: 'A calm river at dawn',
      confirmPassword: 'A calm river at dawn',
    });
    expect(firstMessage(result)).toBe(
      'Include at least one special character, such as ! @ # or -.',
    );
  });

  it('accepts a password that meets every rule', () => {
    const result = setPasswordSchema.safeParse({
      password: 'A calm river at dawn!',
      confirmPassword: 'A calm river at dawn!',
    });
    expect(result.success).toBe(true);
  });
});

describe('passwordRuleChecks', () => {
  const email = 'daniel.ubani@studipod.com';

  it('passes a long phrase with an uppercase letter, a special character and no personal details', () => {
    expect(passwordRuleChecks('Correct horse battery!', email)).toEqual({
      minLength: true,
      maxLength: true,
      hasUppercase: true,
      hasSpecialCharacter: true,
      noPersonalInfo: true,
    });
  });

  it('detects missing uppercase letters and special characters', () => {
    const checks = passwordRuleChecks('correct horse battery', email);
    expect(checks.hasUppercase).toBe(false);
    expect(checks.hasSpecialCharacter).toBe(false);
    expect(passwordRuleChecks('Éclair-river-dawn', email).hasUppercase).toBe(true);
  });

  it('treats any symbol as special, but not letters, digits or spaces', () => {
    for (const special of ['!', '@', '#', '$', '%', '&', '*', '-', '_', '.', '?', '£']) {
      expect(passwordRuleChecks(`River${special}`, email).hasSpecialCharacter).toBe(true);
    }
    expect(passwordRuleChecks('River Dawn 2026', email).hasSpecialCharacter).toBe(false);
  });

  it('flags passwords that contain part of the name or email', () => {
    expect(passwordRuleChecks('daniel-is-great-2026', email).noPersonalInfo).toBe(false);
    expect(passwordRuleChecks('my UBANI password!!', email).noPersonalInfo).toBe(false);
  });

  it('does not mark the personal-info rule as met for an empty password', () => {
    expect(passwordRuleChecks('', email).noPersonalInfo).toBe(false);
  });
});
