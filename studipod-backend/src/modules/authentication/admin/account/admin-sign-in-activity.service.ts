import { Injectable } from '@nestjs/common';
import { describeDevice, maskIpAddress } from '../../../../common/utils/client-device';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import type { AuditLog, Prisma } from '../../../../database/prisma/generated/client';
import { AdministratorsService } from '../../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../../admin/audit-logs/audit-log.service';
import { EmailService } from '../../../email/email.service';
import { ADMIN_AUTH_AUDIT } from '../admin-auth.constants';
import { AdminAuthEmails } from '../admin-auth.emails';
import type { AuthenticatedAdministrator } from '../admin-session.service';
import { ADMIN_ACCOUNT_AUDIT, ADMIN_ACCOUNT_RULES } from './admin-account.constants';
import { signInEventNotFound } from './admin-account.errors';
import { isUuid } from './uuid';

export type SignInEventType = 'SIGN_IN_SUCCEEDED' | 'SIGN_IN_FAILED' | 'PASSWORD_CHANGED';
export type SignInFailureReason = 'WRONG_PASSWORD' | 'WRONG_CODE' | 'ACCOUNT_LOCKED';

/** The `SignInEvent` object of the admin account contract. */
export interface SignInEventView {
  readonly id: string;
  readonly type: SignInEventType;
  readonly at: string;
  readonly deviceLabel: string | null;
  readonly location: string | null;
  readonly ipMasked: string | null;
  readonly failureReason: SignInFailureReason | null;
  readonly otherSessionsSignedOut: number | null;
  readonly reportedAt: string | null;
}

type ActivityRecord = AuditLog & { signInReport: { reportedAt: Date } | null };

const ACTIVITY_ACTIONS = [
  ADMIN_AUTH_AUDIT.signedIn,
  ADMIN_AUTH_AUDIT.signInFailed,
  ADMIN_AUTH_AUDIT.signInLocked,
  ADMIN_AUTH_AUDIT.codeFailed,
  ADMIN_AUTH_AUDIT.passwordChanged,
];

function metadataOf(record: AuditLog): Record<string, unknown> {
  const { metadata } = record;
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
}

/** Maps an audit entry to an activity event, or null when it is not one the page shows. */
export function toSignInEvent(record: ActivityRecord): SignInEventView | null {
  const metadata = metadataOf(record);
  const classified = classify(record.action, metadata);
  if (!classified) return null;
  const otherSessionsSignedOut = metadata.otherSessionsSignedOut;
  return {
    id: record.id,
    type: classified.type,
    at: record.createdAt.toISOString(),
    deviceLabel: record.userAgent ? describeDevice(record.userAgent).label : null,
    location: record.location,
    ipMasked: maskIpAddress(record.ipAddress),
    failureReason: classified.failureReason,
    otherSessionsSignedOut:
      classified.type === 'PASSWORD_CHANGED'
        ? typeof otherSessionsSignedOut === 'number'
          ? otherSessionsSignedOut
          : 0
        : null,
    reportedAt: record.signInReport?.reportedAt.toISOString() ?? null,
  };
}

function classify(
  action: string,
  metadata: Record<string, unknown>,
): { type: SignInEventType; failureReason: SignInFailureReason | null } | null {
  switch (action) {
    case ADMIN_AUTH_AUDIT.signedIn:
      return { type: 'SIGN_IN_SUCCEEDED', failureReason: null };
    case ADMIN_AUTH_AUDIT.passwordChanged:
      return { type: 'PASSWORD_CHANGED', failureReason: null };
    case ADMIN_AUTH_AUDIT.signInFailed:
      return { type: 'SIGN_IN_FAILED', failureReason: 'WRONG_PASSWORD' };
    case ADMIN_AUTH_AUDIT.signInLocked:
      return { type: 'SIGN_IN_FAILED', failureReason: 'ACCOUNT_LOCKED' };
    case ADMIN_AUTH_AUDIT.codeFailed:
      // Expired or replaced codes are not guesses; only wrong codes are shown.
      return metadata.reason === undefined
        ? { type: 'SIGN_IN_FAILED', failureReason: 'WRONG_CODE' }
        : null;
    default:
      return null;
  }
}

/** Sign-in activity: sign-ins, failed attempts and password changes from the audit log. */
@Injectable()
export class AdminSignInActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdministratorsService,
    private readonly audit: AuditLogService,
    private readonly email: EmailService,
    private readonly emails: AdminAuthEmails,
  ) {}

  /** The last 30 days, newest first. */
  async list(current: AuthenticatedAdministrator): Promise<SignInEventView[]> {
    const records = await this.prisma.auditLog.findMany({
      where: this.ownActivity(current),
      include: { signInReport: { select: { reportedAt: true } } },
      orderBy: { createdAt: 'desc' },
      take: ADMIN_ACCOUNT_RULES.activityMaxEvents,
    });
    return records
      .map((record) => toSignInEvent(record))
      .filter((event): event is SignInEventView => event !== null);
  }

  /**
   * Flags a failed attempt as "This wasn't me" and alerts the Super Admins.
   * Reporting the same attempt again changes nothing.
   */
  async report(
    current: AuthenticatedAdministrator,
    eventId: string,
    context: RequestContext,
  ): Promise<void> {
    if (!isUuid(eventId)) throw signInEventNotFound();
    const record = await this.prisma.auditLog.findFirst({
      where: { AND: [{ id: eventId }, this.ownActivity(current)] },
      include: { signInReport: { select: { reportedAt: true } } },
    });
    const event = record ? toSignInEvent(record) : null;
    if (!record || event?.type !== 'SIGN_IN_FAILED') throw signInEventNotFound();

    const { count } = await this.prisma.adminSignInReport.createMany({
      data: [{ auditLogId: record.id, administratorId: current.id }],
      skipDuplicates: true,
    });
    if (count === 0) return;

    await this.audit.record({
      action: ADMIN_ACCOUNT_AUDIT.signInReported,
      outcome: AuditOutcome.SUCCESS,
      administratorId: current.id,
      email: current.email,
      context,
      metadata: { auditLogId: record.id },
    });
    const reporter = await this.administrators.findById(current.id);
    if (!reporter) return;
    const superAdmins = await this.administrators.findActiveSuperAdmins();
    for (const recipient of superAdmins) {
      this.email.sendInBackground(
        await this.emails.signInReportedAlert(recipient, reporter.account, {
          at: record.createdAt,
          ipAddress: record.ipAddress,
          location: record.location,
        }),
      );
    }
  }

  /**
   * Entries about this administrator within the window. Attempts made while the
   * email was locked are recorded before the account is looked up, so they are
   * matched by email.
   */
  private ownActivity(current: AuthenticatedAdministrator): Prisma.AuditLogWhereInput {
    return {
      action: { in: ACTIVITY_ACTIONS },
      createdAt: { gte: new Date(Date.now() - ADMIN_ACCOUNT_RULES.activityWindowMs) },
      OR: [{ administratorId: current.id }, { administratorId: null, email: current.email }],
    };
  }
}
