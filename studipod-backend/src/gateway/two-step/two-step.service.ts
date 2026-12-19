import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome, type User } from '../../database/prisma/generated/client';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { TwoStepStore } from '../../modules/authentication/two-step/two-step.store';
import { AccountEmails } from '../../modules/users/account-emails';
import { AccountPasswordCheck } from '../account/account-password-check';
import { candidateUnauthenticated } from '../candidate-auth/candidate-auth.errors';
import { CandidateLoginLockout } from '../candidate-auth/candidate-login-lockout.service';
import { TWO_STEP_AUDIT } from './two-step.constants';
import {
  codesLocked,
  twoStepAlreadyOn,
  twoStepCodeIncorrect,
  twoStepConfirmationRequired,
  twoStepNotOn,
  twoStepSetupExpired,
} from './two-step.errors';

export interface TwoStepStatusView {
  readonly enabled: boolean;
  readonly enabledAt: string | null;
  readonly recoveryCodesLeft: number;
}

export interface TwoStepSetupView {
  readonly secret: string;
  readonly otpauthUri: string;
  readonly expiresAt: string;
}

export interface RecoveryCodesView {
  readonly recoveryCodes: readonly string[];
  readonly generatedAt: string;
}

export interface TwoStepEnabledView extends RecoveryCodesView {
  readonly enabledAt: string;
}

/** A code from the authenticator app, or one of the recovery codes. */
export interface SecondFactor {
  readonly code?: string;
  readonly recoveryCode?: string;
}

export type FactorUsed =
  { readonly kind: 'code' } | { readonly kind: 'recovery-code'; readonly codesLeft: number };

/**
 * Settings › Password & security › Two-step verification, and the code check shared with the
 * log-in step. Every code check counts toward the account's 5-try pause.
 */
@Injectable()
export class TwoStepService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: TwoStepStore,
    private readonly lockout: CandidateLoginLockout,
    private readonly passwordCheck: AccountPasswordCheck,
    private readonly emails: AccountEmails,
    private readonly audit: AuditLogService,
  ) {}

  async status(userId: string): Promise<TwoStepStatusView> {
    const status = await this.store.status(userId);
    return {
      enabled: status.enabled,
      enabledAt: status.enabledAt?.toISOString() ?? null,
      recoveryCodesLeft: status.recoveryCodesLeft,
    };
  }

  /** A new key for the authenticator app. Re-enrolling while on needs turning it off first. */
  async startSetup(userId: string): Promise<TwoStepSetupView> {
    const user = await this.user(userId);
    if (await this.store.isEnabled(user.id)) throw twoStepAlreadyOn();
    const setup = await this.store.beginSetup(user.id, user.email, new Date());
    return { ...setup, expiresAt: setup.expiresAt.toISOString() };
  }

  /** The first code from the app turns it on. The recovery codes are shown this once. */
  async confirmSetup(userId: string, code: string): Promise<TwoStepEnabledView> {
    const user = await this.user(userId);
    if (await this.store.isEnabled(user.id)) throw twoStepAlreadyOn();
    const now = new Date();
    if (!(await this.store.hasPendingSetup(user.id, now))) throw twoStepSetupExpired();

    let codes: readonly string[] = [];
    await this.checkWithLockout(user.id, async () => {
      const result = await this.store.confirmSetup(user.id, code, now);
      if (result.ok) codes = result.recoveryCodes;
      else if (result.reason === 'NO_SETUP') throw twoStepSetupExpired();
      return result.ok;
    });
    this.emails.twoStepOn(user, now);
    await this.record(TWO_STEP_AUDIT.enabled, user.id);
    return { enabledAt: now.toISOString(), recoveryCodes: codes, generatedAt: now.toISOString() };
  }

  /** A new set of recovery codes: needs a code from the app, or the password. */
  async regenerateCodes(
    userId: string,
    proof: { readonly code?: string; readonly password?: string },
  ): Promise<RecoveryCodesView> {
    const user = await this.user(userId);
    if (!(await this.store.isEnabled(user.id))) throw twoStepNotOn();
    if (proof.code) {
      await this.verify(user.id, { code: proof.code });
    } else if (proof.password !== undefined && user.passwordHash) {
      await this.passwordCheck.confirm(user.email, user.passwordHash, proof.password);
    } else {
      throw twoStepConfirmationRequired(user.passwordHash ? 'code-or-password' : 'code');
    }
    const now = new Date();
    const recoveryCodes = await this.store.regenerateCodes(user.id);
    this.emails.recoveryCodesRegenerated(user, now);
    await this.record(TWO_STEP_AUDIT.recoveryCodesRegenerated, user.id);
    return { recoveryCodes, generatedAt: now.toISOString() };
  }

  /**
   * Turns it off: the password (when the account has one) and a code from the app or a
   * recovery code. The secret and the recovery codes are deleted.
   */
  async turnOff(
    userId: string,
    proof: SecondFactor & { readonly password?: string },
  ): Promise<TwoStepStatusView> {
    const user = await this.user(userId);
    if (!(await this.store.isEnabled(user.id))) throw twoStepNotOn();
    if (!proof.code && !proof.recoveryCode) throw twoStepConfirmationRequired('code');
    if (user.passwordHash) {
      await this.passwordCheck.confirm(user.email, user.passwordHash, proof.password);
    }
    await this.verify(user.id, proof);
    const now = new Date();
    if (await this.store.turnOff(user.id)) {
      this.emails.twoStepOff(user, now);
      await this.record(TWO_STEP_AUDIT.disabled, user.id);
    }
    return { enabled: false, enabledAt: null, recoveryCodesLeft: 0 };
  }

  /**
   * Checks a code from the app (each works once) or spends a recovery code. Wrong ones count
   * toward the 5-try pause; refused while paused.
   */
  async verify(userId: string, factor: SecondFactor): Promise<FactorUsed> {
    if (!factor.code && !factor.recoveryCode) throw twoStepConfirmationRequired('code');
    const now = new Date();
    let used: FactorUsed = { kind: 'code' };
    await this.checkWithLockout(userId, async () => {
      if (factor.code) return this.store.checkCode(userId, factor.code, now);
      const left = await this.store.useRecoveryCode(userId, factor.recoveryCode ?? '', now);
      if (left === null) return false;
      used = { kind: 'recovery-code', codesLeft: left };
      return true;
    });
    return used;
  }

  /** After a log-in with a recovery code: the email and the audit entry. */
  async recoveryCodeUsed(user: User, codesLeft: number): Promise<void> {
    this.emails.recoveryCodeUsed(user, new Date(), codesLeft);
    await this.record(TWO_STEP_AUDIT.recoveryCodeUsed, user.id, { codesLeft });
  }

  private async checkWithLockout(userId: string, check: () => Promise<boolean>): Promise<void> {
    const reservation = await this.lockout.reserveCodeAttempt(userId);
    if (!reservation.allowed) throw codesLocked(reservation.lockedUntil);
    if (await check()) {
      await this.lockout.clearCodeFailures(userId);
      return;
    }
    const outcome = await this.lockout.registerCodeFailure(userId, reservation.attempt);
    throw outcome.locked
      ? codesLocked(outcome.lockedUntil)
      : twoStepCodeIncorrect(outcome.attemptsRemaining);
  }

  private async user(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw candidateUnauthenticated();
    return user;
  }

  private async record(
    action: string,
    userId: string,
    extra: Readonly<Record<string, unknown>> = {},
  ): Promise<void> {
    await this.audit.recordSafely({
      action,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, ...extra },
    });
  }
}
