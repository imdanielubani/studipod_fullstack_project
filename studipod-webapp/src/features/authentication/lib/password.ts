/** Candidate password rules from the design: at least 8 characters, a letter and a number. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRule = 'length' | 'letter' | 'number';

export const PASSWORD_RULES: readonly PasswordRule[] = ['length', 'letter', 'number'];

const LETTER = /\p{L}/u;
const NUMBER = /\p{Nd}/u;

export function checkPasswordRules(password: string): Record<PasswordRule, boolean> {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH,
    letter: LETTER.test(password),
    number: NUMBER.test(password),
  };
}

export function meetsPasswordRules(password: string): boolean {
  const rules = checkPasswordRules(password);
  return rules.length && rules.letter && rules.number && password.length <= PASSWORD_MAX_LENGTH;
}

/**
 * Strength from 1 (too weak) to 4 (strong). The design shows "Too weak" (one red bar) and
 * "Strong" (four green bars); the steps between follow the same scale.
 */
export function passwordStrength(password: string): 1 | 2 | 3 | 4 {
  if (!meetsPasswordRules(password)) return 1;
  const hasMixedCase = /\p{Ll}/u.test(password) && /\p{Lu}/u.test(password);
  const hasSymbol = /[^\p{L}\p{Nd}\s]/u.test(password);
  const extras = [password.length >= 12, hasMixedCase, hasSymbol].filter(Boolean).length;
  if (extras >= 2) return 4;
  if (extras === 1) return 3;
  return 2;
}
