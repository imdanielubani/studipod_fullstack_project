import { DeactivationRequestStatus, UserStatus } from '../../../database/prisma/generated/client';
import type { UserListStatus } from './admin-users.constants';

// Pure helpers for how candidates appear in the admin dashboard. No database access.

const BULLETS = '•••';

/** "usr_2f81c0aa": the last 8 hex digits of the account id (the random part of a UUIDv7). */
export function userReference(id: string): string {
  return `usr_${id.replace(/-/g, '').slice(-8).toLowerCase()}`;
}

/** The 8 hex digits of a "usr_…" reference, or null when the text isn't one. */
export function referenceDigits(text: string): string | null {
  const match = /^usr_([0-9a-f]{8})$/i.exec(text.trim());
  return match?.[1] ? match[1].toLowerCase() : null;
}

/** "chiamaka.eze@gmail.com" → "c•••@g•••.com". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return BULLETS;
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${email.charAt(0)}${BULLETS}@${domain.charAt(0)}${BULLETS}${tld}`;
}

export function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() || '?';
}

export function fullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}

/**
 * One status per account, most serious first: blocked, suspended, closed after a
 * deactivation, asked to be deactivated, email not confirmed yet, active.
 */
export function listStatus(user: {
  status: UserStatus;
  emailVerifiedAt: Date | null;
  deactivationStatus: DeactivationRequestStatus | null;
}): UserListStatus {
  if (user.status === UserStatus.BLOCKED) return 'blocked';
  if (user.status === UserStatus.SUSPENDED) return 'suspended';
  if (user.status === UserStatus.DEACTIVATED) return 'deactivated';
  if (user.deactivationStatus === DeactivationRequestStatus.PENDING)
    return 'deactivation-requested';
  if (!user.emailVerifiedAt) return 'pending';
  return 'active';
}

const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Windows NT 10/, 'Windows'],
  [/Windows/, 'Windows'],
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** "Chrome on Windows", from a User-Agent header; null when it can't be read. */
export function deviceName(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? null;
}
