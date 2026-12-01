import { Injectable } from '@nestjs/common';
import { ADMIN_AUTH_RULES, type PasswordPolicyRule } from '../admin/admin-auth.constants';
import { BreachedPasswordChecker } from './breached-password.checker';

export interface PasswordOwner {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
}

/**
 * Character rules, shared with the admin dashboard's checklist
 * (studipod-admin-dashboard/src/features/authentication/schemas/auth-schemas.ts).
 * Keep both in step.
 *
 * - Uppercase: any uppercase letter, including accented ones (A–Z, É, Ö…).
 * - Special character: anything that is not a letter, a digit or a space
 *   (for example ! @ # $ % & * - _ . ?).
 */
export const UPPERCASE_PATTERN = /\p{Lu}/u;
export const SPECIAL_CHARACTER_PATTERN = /[^\p{L}\p{N}\s]/u;

/** Words a password must not contain: names and email fragments of 3+ characters. */
export function personalFragments(owner: PasswordOwner): string[] {
  const localPart = owner.email.split('@')[0] ?? '';
  const candidates = [
    owner.firstName,
    owner.lastName,
    localPart,
    ...localPart.split(/[._+-]+/),
    ...owner.firstName.split(/[\s'-]+/),
    ...owner.lastName.split(/[\s'-]+/),
  ];
  return [
    ...new Set(
      candidates
        .map((fragment) => fragment.trim().toLowerCase())
        .filter((fragment) => fragment.length >= ADMIN_AUTH_RULES.personalInfoMinLength),
    ),
  ];
}

/** The local rules, in the order they are reported. Returns the first one broken, or null. */
export function checkLocalRules(password: string, owner: PasswordOwner): PasswordPolicyRule | null {
  const length = [...password].length;
  if (length < ADMIN_AUTH_RULES.passwordMinLength) return 'TOO_SHORT';
  if (length > ADMIN_AUTH_RULES.passwordMaxLength) return 'TOO_LONG';
  if (!UPPERCASE_PATTERN.test(password)) return 'NO_UPPERCASE';
  if (!SPECIAL_CHARACTER_PATTERN.test(password)) return 'NO_SPECIAL_CHARACTER';
  const lowered = password.toLowerCase();
  if (personalFragments(owner).some((fragment) => lowered.includes(fragment))) {
    return 'CONTAINS_PERSONAL_INFO';
  }
  return null;
}

/**
 * Administrator password rules: 12–128 characters, at least one uppercase
 * letter and one special character, no names or email, not in a known breach.
 */
@Injectable()
export class PasswordPolicy {
  constructor(private readonly breaches: BreachedPasswordChecker) {}

  async firstViolation(password: string, owner: PasswordOwner): Promise<PasswordPolicyRule | null> {
    const local = checkLocalRules(password, owner);
    if (local) return local;
    if (await this.breaches.isBreached(password)) return 'BREACHED';
    return null;
  }
}
