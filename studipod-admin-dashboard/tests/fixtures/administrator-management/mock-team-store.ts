import { ApiError } from '@/services/http/api-error';

import {
  STAFF_EMAIL_DOMAIN,
  TEAM_ERROR_CODES as CODES,
  TEAM_LIMITS,
  type TeamChallenge,
  type TeamConfirmResult,
  type TeamPurpose,
} from '@/features/administrator-management/api/contract';
import {
  ME_ID,
  SUPER_ADMIN_ROLE_ID,
  seedAdministrators,
  seedRoles,
  type MockAdministrator,
  type MockRole,
} from './mock-team-data';

/** The emailed code every mock team confirmation accepts. */
export const MOCK_TEAM_CODE = '123456';

const MINUTE_MS = 60_000;
const INVITE_MS = 72 * 60 * MINUTE_MS;
const MAX_ATTEMPTS = 5;

type Pending = { purpose: TeamPurpose; apply: () => TeamConfirmResult };
type Challenge = TeamChallenge & { pending: Pending; attemptsLeft: number; used: boolean };

export function fail(
  status: number,
  code: string,
  message: string,
  meta?: Readonly<Record<string, unknown>>,
): never {
  throw new ApiError({
    status,
    code,
    message,
    requestId: 'mock_req',
    ...(meta ? { meta } : {}),
  });
}

export function validation(field: string, issue = 'invalid'): never {
  throw new ApiError({
    status: 400,
    code: CODES.validation,
    message: 'Some fields are missing or invalid.',
    requestId: 'mock_req',
    fieldErrors: [{ field, issue }],
  });
}

export function checkReason(reason: string): string {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > TEAM_LIMITS.reason) validation('reason');
  return trimmed;
}

/**
 * In-memory team (administrators, roles and pending code confirmations) shared by the mock
 * administrators and roles APIs, so a change on one screen shows on the other. Follows the
 * backend guard rails: nobody changes their own access, there is always an active Super
 * Admin, built-in roles are read only and a role with members can't be deleted without
 * moving them.
 */
export class MockTeamStore {
  readonly roles: MockRole[] = seedRoles();
  readonly administrators: MockAdministrator[] = seedAdministrators();
  private readonly challenges = new Map<string, Challenge>();
  private sequence = 0;

  nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.sequence}`;
  }

  role(id: string): MockRole {
    return (
      this.roles.find((r) => r.id === id) ??
      fail(404, CODES.notFound, 'We couldn’t find this role.')
    );
  }

  administrator(id: string): MockAdministrator {
    return (
      this.administrators.find((a) => a.id === id) ??
      fail(404, CODES.notFound, 'We couldn’t find this administrator.')
    );
  }

  me(): MockAdministrator {
    return this.administrator(ME_ID);
  }

  myPermissions(): Set<string> {
    return new Set(this.me().roleIds.flatMap((id) => this.role(id).permissions));
  }

  isSuperAdmin(admin: MockAdministrator): boolean {
    return admin.roleIds.includes(SUPER_ADMIN_ROLE_ID);
  }

  activeSuperAdmins(): MockAdministrator[] {
    return this.administrators.filter((a) => a.status === 'active' && this.isSuperAdmin(a));
  }

  /** True when this would take away the last active Super Admin. */
  isLastSuperAdmin(admin: MockAdministrator): boolean {
    return (
      admin.status === 'active' &&
      this.isSuperAdmin(admin) &&
      this.activeSuperAdmins().every((a) => a.id === admin.id)
    );
  }

  checkGrantable(permissions: ReadonlyArray<string>): void {
    const mine = this.myPermissions();
    const missing = permissions.filter((p) => !mine.has(p));
    if (missing.length > 0) {
      fail(403, CODES.permissionNotHeld, 'You can’t give permissions you don’t have.', {
        permissions: missing,
      });
    }
  }

  checkTarget(admin: MockAdministrator): void {
    if (admin.id === ME_ID) fail(409, CODES.notYourself, 'You can’t change your own access.');
  }

  checkEmail(email: string): string {
    const value = email.trim().toLowerCase();
    if (!value.endsWith(`@${STAFF_EMAIL_DOMAIN}`) || value.length > TEAM_LIMITS.email) {
      validation('email', 'domain');
    }
    if (this.administrators.some((a) => a.email === value)) {
      fail(409, CODES.emailTaken, 'This person is already an administrator.');
    }
    return value;
  }

  inviteExpiry(): string {
    return new Date(Date.now() + INVITE_MS).toISOString();
  }

  /** Emails a code (not really) and keeps the change until the code is confirmed. */
  challenge(pending: Pending): TeamChallenge {
    const now = Date.now();
    const view: TeamChallenge = {
      challengeId: this.nextId('chl'),
      maskedEmail: 'd•••@s•••.com',
      codeExpiresAt: new Date(now + 10 * MINUTE_MS).toISOString(),
      resendAvailableAt: new Date(now + MINUTE_MS).toISOString(),
    };
    this.challenges.set(view.challengeId, {
      ...view,
      pending,
      attemptsLeft: MAX_ATTEMPTS,
      used: false,
    });
    return view;
  }

  confirm(challengeId: string, code: string): TeamConfirmResult {
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.used || challenge.attemptsLeft <= 0) {
      fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
    }
    if (code !== MOCK_TEAM_CODE) {
      challenge.attemptsLeft -= 1;
      if (challenge.attemptsLeft <= 0) {
        fail(423, CODES.accountLocked, 'Too many incorrect codes.');
      }
      fail(400, CODES.codeIncorrect, 'That code is incorrect.', {
        attemptsRemaining: challenge.attemptsLeft,
      });
    }
    challenge.used = true;
    return challenge.pending.apply();
  }

  resend(challengeId: string): TeamChallenge {
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.used) {
      fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
    }
    const now = Date.now();
    const next = {
      ...challenge,
      codeExpiresAt: new Date(now + 10 * MINUTE_MS).toISOString(),
      resendAvailableAt: new Date(now + MINUTE_MS).toISOString(),
    };
    this.challenges.set(challengeId, next);
    const { challengeId: id, maskedEmail, codeExpiresAt, resendAvailableAt } = next;
    return { challengeId: id, maskedEmail, codeExpiresAt, resendAvailableAt };
  }
}

let shared: MockTeamStore | null = null;

/** One team for the page load, used by both mock APIs. */
export function sharedMockTeam(): MockTeamStore {
  shared ??= new MockTeamStore();
  return shared;
}
