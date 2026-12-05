import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  DeactivationRequestStatus,
  type UserDeactivationRequest,
} from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import {
  DEACTIVATION_AUDIT,
  DEACTIVATION_RULES,
  addDays,
  isDeactivationReason,
  type DeactivationReason,
} from '../../modules/users/account-deactivation';
import { AccountEmails } from '../../modules/users/account-emails';
import { normaliseEmail } from '../candidate-auth/candidate-accounts.service';
import {
  accountLocked,
  candidateUnauthenticated,
  passwordIncorrect,
} from '../candidate-auth/candidate-auth.errors';
import { CandidateLoginLockout } from '../candidate-auth/candidate-login-lockout.service';
import { deactivationAlreadyRequested, noDeactivationRequest } from './account-deactivation.errors';
import type { RequestDeactivationDto } from './dto/account-deactivation.dto';

export interface DeactivationRequestView {
  readonly status: 'none' | 'pending' | 'declined';
  /** Asking needs the password (false for accounts that only use Google or Apple). */
  readonly needsPassword: boolean;
  readonly reason?: DeactivationReason;
  readonly details?: string | null;
  readonly requestedAt?: string;
  readonly answerBy?: string;
  readonly decidedAt?: string | null;
  readonly declineMessage?: string | null;
}

export function deactivationView(
  request: UserDeactivationRequest | null,
  needsPassword: boolean,
): DeactivationRequestView {
  if (!request || request.status === DeactivationRequestStatus.APPROVED) {
    return { status: 'none', needsPassword };
  }
  return {
    needsPassword,
    status: request.status === DeactivationRequestStatus.PENDING ? 'pending' : 'declined',
    reason: isDeactivationReason(request.reason) ? request.reason : 'other',
    details: request.details,
    requestedAt: request.requestedAt.toISOString(),
    answerBy: request.dueAt.toISOString(),
    decidedAt: request.decidedAt?.toISOString() ?? null,
    declineMessage: request.declineMessage,
  };
}

/**
 * Settings › Delete account in the webapp. Deleting is a request: StudiPod answers within
 * 30 days and the account works as usual until then. The password confirms it is the owner.
 */
@Injectable()
export class AccountDeactivationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly lockout: CandidateLoginLockout,
    private readonly audit: AuditLogService,
    private readonly emails: AccountEmails,
  ) {}

  async current(userId: string): Promise<DeactivationRequestView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, deactivationRequest: true },
    });
    if (!user) throw candidateUnauthenticated();
    return deactivationView(user.deactivationRequest, user.passwordHash !== null);
  }

  async request(userId: string, input: RequestDeactivationDto): Promise<DeactivationRequestView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { deactivationRequest: true },
    });
    if (!user) throw candidateUnauthenticated();
    const existing = user.deactivationRequest;
    if (existing?.status === DeactivationRequestStatus.PENDING) {
      throw deactivationAlreadyRequested(existing.dueAt);
    }
    if (user.passwordHash) await this.checkPassword(user.email, user.passwordHash, input.password);

    const now = new Date();
    const answerBy = addDays(now, DEACTIVATION_RULES.answerWithinDays);
    const details = input.details?.trim() || null;
    const data = {
      reason: input.reason,
      details,
      status: DeactivationRequestStatus.PENDING,
      requestedAt: now,
      dueAt: answerBy,
      decidedAt: null,
      decidedById: null,
      declineMessage: null,
      eraseAt: null,
    };
    const saved = await this.prisma.userDeactivationRequest.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    await this.audit.recordSafely({
      action: DEACTIVATION_AUDIT.requested,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, reason: input.reason },
    });
    this.emails.deactivationRequested(user, answerBy);
    return deactivationView(saved, user.passwordHash !== null);
  }

  async cancel(userId: string): Promise<void> {
    const { count } = await this.prisma.userDeactivationRequest.deleteMany({
      where: { userId, status: DeactivationRequestStatus.PENDING },
    });
    if (count === 0) throw noDeactivationRequest();
    await this.audit.recordSafely({
      action: DEACTIVATION_AUDIT.cancelled,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId },
    });
  }

  /** Same 5-try pause as log in, so the form can't be used to guess the password. */
  private async checkPassword(
    rawEmail: string,
    passwordHash: string,
    password: string | undefined,
  ): Promise<void> {
    const email = normaliseEmail(rawEmail);
    const reservation = await this.lockout.reserveAttempt(email);
    if (!reservation.allowed) throw accountLocked(reservation.lockedUntil);
    if (password && (await this.hasher.verify(passwordHash, password))) {
      await this.lockout.clearFailures(email);
      return;
    }
    const outcome = await this.lockout.registerFailure(email, reservation.attempt);
    if (outcome.locked) throw accountLocked(outcome.lockedUntil);
    throw passwordIncorrect();
  }
}
