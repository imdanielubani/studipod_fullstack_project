import { Injectable } from '@nestjs/common';
import { ADMIN_AUTH_RULES, type PasswordPolicyRule } from '../admin/admin-auth.constants';
import { BreachedPasswordChecker } from './breached-password.checker';
import { PasswordHasher } from './password-hasher.service';

export interface PasswordOwner {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  /** Current hash first, then earlier ones (newest first). */
  readonly previousHashes: readonly string[];
}

/** Words a password must not contain: names and email fragments of 3+ characters. */
export function personalFragments(
  owner: Pick<PasswordOwner, 'email' | 'firstName' | 'lastName'>,
): string[] {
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

/** The cheap, local rules. Returns the first rule broken, or null. */
export function checkLocalRules(
  password: string,
  owner: Pick<PasswordOwner, 'email' | 'firstName' | 'lastName'>,
): PasswordPolicyRule | null {
  const length = [...password].length;
  if (length < ADMIN_AUTH_RULES.passwordMinLength) return 'TOO_SHORT';
  if (length > ADMIN_AUTH_RULES.passwordMaxLength) return 'TOO_LONG';
  const lowered = password.toLowerCase();
  if (personalFragments(owner).some((fragment) => lowered.includes(fragment))) {
    return 'CONTAINS_PERSONAL_INFO';
  }
  return null;
}

/**
 * Administrator password rules: 12–128 characters, no names or email,
 * not one of the last five passwords, not in a known breach. No composition rules.
 */
@Injectable()
export class PasswordPolicy {
  constructor(
    private readonly hasher: PasswordHasher,
    private readonly breaches: BreachedPasswordChecker,
  ) {}

  async firstViolation(password: string, owner: PasswordOwner): Promise<PasswordPolicyRule | null> {
    const local = checkLocalRules(password, owner);
    if (local) return local;

    const recent = owner.previousHashes.slice(0, ADMIN_AUTH_RULES.passwordHistorySize);
    for (const hash of recent) {
      if (await this.hasher.verify(hash, password)) return 'RECENTLY_USED';
    }
    if (await this.breaches.isBreached(password)) return 'BREACHED';
    return null;
  }
}
