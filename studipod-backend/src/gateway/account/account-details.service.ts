import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  type User,
  type UserEmailChange,
} from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { candidateUnauthenticated } from '../candidate-auth/candidate-auth.errors';
import { candidateView, type CandidateView } from '../candidate-auth/candidate-session.service';
import { ACCOUNT_AUDIT, ACCOUNT_RULES as RULES } from './account.constants';
import { mobileInvalid } from './account.errors';
import { toE164 } from './phone-number';

/** A new email waiting for its link. */
export interface PendingEmailView {
  readonly email: string;
  readonly sentAt: string;
  readonly expiresAt: string;
  /** When Resend works again (60 seconds after each link). */
  readonly resendAvailableAt: string;
}

/** Settings › Personal information, and what Security and Connected accounts need to know. */
export interface AccountView {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly emailVerified: boolean;
  /** E.164 ("+447700900123"), or null when not added. */
  readonly mobile: string | null;
  /** ISO country from onboarding; a number typed without +code is read as this country's. */
  readonly homeCountry: string | null;
  readonly pendingEmail: PendingEmailView | null;
  /** False for accounts that only log in with Google or Apple. */
  readonly hasPassword: boolean;
  readonly passwordChangedAt: string | null;
  /** The session's candidate, so the webapp shows a new name at once. */
  readonly candidate: CandidateView;
}

export interface AccountDetailsChange {
  readonly firstName?: string;
  readonly lastName?: string;
  /** Empty or null removes the number. */
  readonly mobile?: string | null;
}

export function pendingEmailView(change: UserEmailChange | null): PendingEmailView | null {
  if (!change) return null;
  return {
    email: change.newEmail,
    sentAt: change.sentAt.toISOString(),
    expiresAt: change.expiresAt.toISOString(),
    resendAvailableAt: new Date(
      change.sentAt.getTime() + RULES.emailChangeResendCooldownMs,
    ).toISOString(),
  };
}

type AccountRecord = User & {
  readonly emailChange: UserEmailChange | null;
  readonly onboarding: { readonly answers: unknown } | null;
};

/** The home country from the onboarding Location answer, when there is one. */
export function homeCountryOf(answers: unknown): string | null {
  if (typeof answers !== 'object' || answers === null) return null;
  const location = (answers as { location?: { homeCountry?: unknown } }).location;
  const code = location?.homeCountry;
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code) ? code : null;
}

export function accountView(user: AccountRecord): AccountView {
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    mobile: user.mobileNumber,
    homeCountry: homeCountryOf(user.onboarding?.answers ?? null),
    pendingEmail: pendingEmailView(user.emailChange),
    hasPassword: user.passwordHash !== null,
    passwordChangedAt: user.passwordChangedAt?.toISOString() ?? null,
    candidate: candidateView(user),
  };
}

/** Settings › Personal information: names (same rules as sign-up) and the mobile number. */
@Injectable()
export class AccountDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async current(userId: string): Promise<AccountView> {
    return accountView(await this.load(userId));
  }

  async update(userId: string, change: AccountDetailsChange): Promise<AccountView> {
    const user = await this.load(userId);
    const data: { firstName?: string; lastName?: string; mobileNumber?: string | null } = {};
    if (change.firstName !== undefined) data.firstName = change.firstName.trim();
    if (change.lastName !== undefined) data.lastName = change.lastName.trim();
    if (change.mobile !== undefined) {
      const typed = change.mobile?.trim() ?? '';
      if (typed) {
        const e164 = toE164(typed, homeCountryOf(user.onboarding?.answers ?? null));
        if (!e164) throw mobileInvalid();
        data.mobileNumber = e164;
      } else {
        data.mobileNumber = null;
      }
    }
    const changed = changedFields(user, data);
    if (changed.length === 0) return accountView(user);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: { emailChange: true, onboarding: { select: { answers: true } } },
    });
    // Only which fields changed: never the names or the number themselves.
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.detailsChanged,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, fields: changed },
    });
    return accountView(updated);
  }

  private async load(userId: string): Promise<AccountRecord> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { emailChange: true, onboarding: { select: { answers: true } } },
    });
    if (!user) throw candidateUnauthenticated();
    return user;
  }
}

const FIELD_NAMES = {
  firstName: 'firstName',
  lastName: 'lastName',
  mobileNumber: 'mobile',
} as const;

/** The API names of the fields whose value really changes. */
export function changedFields(
  user: Pick<User, 'firstName' | 'lastName' | 'mobileNumber'>,
  data: { firstName?: string; lastName?: string; mobileNumber?: string | null },
): string[] {
  return (Object.keys(FIELD_NAMES) as (keyof typeof FIELD_NAMES)[])
    .filter((key) => data[key] !== undefined && data[key] !== user[key])
    .map((key) => FIELD_NAMES[key]);
}
