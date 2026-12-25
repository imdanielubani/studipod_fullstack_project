import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { digestsMatch, generateNumericCode, hmacDigest } from '../../../common/utils/secure-token';
import { jwtConfig } from '../../../config/jwt.config';
import { planNotFound } from '../../subscriptions/billing.errors';
import { AdminBillingEntitlementsService } from '../billing/admin-billing-entitlements.service';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdminUserAction,
  DeactivationRequestStatus,
  UserStatus,
  type AdminUserActionChallenge,
  type Prisma,
  type User,
} from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import { TwoStepStore } from '../../authentication/two-step/two-step.store';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { maskEmail as maskAdminEmail } from '../../authentication/admin/admin-sign-in.service';
import { accountLocked } from '../../authentication/admin/admin-auth.errors';
import { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import { EmailService } from '../../email/email.service';
import { EmailContentService } from '../../email/email-content.service';
import { UNRESOLVED_STATUSES, ticketReference } from '../../support/support-tickets';
import { DEACTIVATION_RULES, addDays } from '../../users/account-deactivation';
import { AccountEmails } from '../../users/account-emails';
import { PLAN_FROM_API, PLAN_TO_API, type PlanValue } from '../../users/account-plan';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { fullName } from './admin-users-present';
import {
  ADMIN_USERS_AUDIT,
  ADMIN_USERS_RULES as RULES,
  BLOCK_REASON_LABELS,
  isBlockReason,
  type UserActionKind,
} from './admin-users.constants';
import {
  actionNotAllowed,
  challengeExpired,
  codeExpired,
  codeIncorrect,
  deactivationBlocked,
  noDeactivationRequest,
  resendTooSoon,
  twoStepNotOn,
  userNotFound,
} from './admin-users.errors';
import { forgetPushOfEndedSessions } from '../../push-notifications/session-push-subscriptions';
import type { StartUserActionDto } from './dto/admin-users.dto';

export interface UserPlanView {
  readonly userId: string;
  readonly plan: PlanValue;
  /** When an administrator last changed it; null if never. */
  readonly planUpdatedAt: string | null;
}

export interface UserActionChallengeView {
  readonly challengeId: string;
  /** The administrator's own email, masked ("d••••@studipod.com"). */
  readonly maskedEmail: string;
  readonly codeExpiresAt: string;
  readonly resendAvailableAt: string;
}

export interface UserActionResultView {
  readonly action: UserActionKind;
  readonly userId: string;
  /** Show contact: the full details and when they hide again. */
  readonly contact?: {
    readonly email: string;
    readonly phone: string | null;
    readonly until: string;
  };
  /** Approve deactivation: when the account's data is erased. */
  readonly eraseAt?: string;
  /** Sign out everywhere: how many devices were signed out. */
  readonly sessionsEnded?: number;
}

const TO_DB: Record<UserActionKind, AdminUserAction> = {
  reactivate: AdminUserAction.REACTIVATE,
  block: AdminUserAction.BLOCK,
  unblock: AdminUserAction.UNBLOCK,
  'show-contact': AdminUserAction.SHOW_CONTACT,
  'approve-deactivation': AdminUserAction.APPROVE_DEACTIVATION,
  'sign-out-everywhere': AdminUserAction.SIGN_OUT_EVERYWHERE,
  'reset-two-step': AdminUserAction.RESET_TWO_STEP,
};
const FROM_DB = Object.fromEntries(Object.entries(TO_DB).map(([kind, db]) => [db, kind])) as Record<
  AdminUserAction,
  UserActionKind
>;

/** The statuses each action starts from. */
const ALLOWED_FROM: Record<UserActionKind, readonly UserStatus[]> = {
  reactivate: [UserStatus.SUSPENDED],
  block: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
  unblock: [UserStatus.BLOCKED],
  'show-contact': [UserStatus.ACTIVE, UserStatus.SUSPENDED, UserStatus.BLOCKED],
  'approve-deactivation': [UserStatus.ACTIVE],
  'sign-out-everywhere': [UserStatus.ACTIVE, UserStatus.SUSPENDED],
  'reset-two-step': [UserStatus.ACTIVE, UserStatus.SUSPENDED, UserStatus.BLOCKED],
};

const MS_PER_MINUTE = 60_000;

/** "blocking Chiamaka Eze", as in the code email and the dashboard. */
export function actionPhrase(action: UserActionKind, name: string): string {
  switch (action) {
    case 'reactivate':
      return `reactivating ${name}`;
    case 'block':
      return `blocking ${name}`;
    case 'unblock':
      return `unblocking ${name}`;
    case 'show-contact':
      return `showing ${name}’s contact details`;
    case 'approve-deactivation':
      return `deactivating ${name}’s account`;
    case 'sign-out-everywhere':
      return `signing ${name} out of every device`;
    case 'reset-two-step':
      return `turning off ${name}’s two-step verification`;
  }
}

/**
 * Sensitive changes to a candidate account. Each needs a reason (kept in the
 * audit log) and a 6-digit code emailed to the administrator.
 */
@Injectable()
export class AdminUserActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly lockout: SignInLockoutService,
    private readonly mailer: EmailService,
    private readonly accountEmails: AccountEmails,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
    private readonly content: EmailContentService,
    private readonly twoStep: TwoStepStore,
    private readonly billing: AdminBillingEntitlementsService,
  ) {}

  async start(
    admin: AuthenticatedAdministrator,
    userId: string,
    input: StartUserActionDto,
    context: RequestContext,
  ): Promise<UserActionChallengeView> {
    const user = await this.findUser(userId);
    await this.checkAllowed(input.action, user);
    const { reason, details } = actionReason(input);
    const now = new Date();
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);

    const challenge = await this.prisma.$transaction(async (tx) => {
      // Only the newest confirmation works.
      await tx.adminUserActionChallenge.updateMany({
        where: { administratorId: admin.id, consumedAt: null },
        data: { consumedAt: now },
      });
      const created = await tx.adminUserActionChallenge.create({
        data: {
          administratorId: admin.id,
          userId: user.id,
          action: TO_DB[input.action],
          reason,
          details,
          codeDigest: 'pending',
          codeExpiresAt,
          resendAvailableAt,
          attemptsRemaining: RULES.maxCodeAttempts,
          expiresAt: new Date(now.getTime() + RULES.challengeTtlMs),
        },
      });
      return tx.adminUserActionChallenge.update({
        where: { id: created.id },
        data: { codeDigest: this.codeDigest(created.id, code) },
      });
    });

    await this.sendCode(
      admin,
      code,
      actionPhrase(input.action, fullName(user.firstName, user.lastName)),
    );
    await this.audit.recordSafely({
      action: ADMIN_USERS_AUDIT.codeSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { userId: user.id, action: input.action },
    });
    return {
      challengeId: challenge.id,
      maskedEmail: maskAdminEmail(admin.email),
      codeExpiresAt: codeExpiresAt.toISOString(),
      resendAvailableAt: resendAvailableAt.toISOString(),
    };
  }

  async resend(
    admin: AuthenticatedAdministrator,
    challengeId: string,
  ): Promise<Omit<UserActionChallengeView, 'challengeId' | 'maskedEmail'>> {
    const challenge = await this.openChallenge(admin, challengeId);
    const now = new Date();
    if (challenge.resendAvailableAt > now) throw resendTooSoon(challenge.resendAvailableAt);
    if (challenge.resendCount >= RULES.maxResends) throw challengeExpired();
    const user = await this.findUser(challenge.userId);
    const code = generateNumericCode(RULES.codeLength);
    const codeExpiresAt = new Date(now.getTime() + RULES.codeTtlMs);
    const resendAvailableAt = new Date(now.getTime() + RULES.resendCooldownMs);
    // Two resends racing can't both win; tries aren't refilled.
    const { count } = await this.prisma.adminUserActionChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, resendCount: challenge.resendCount },
      data: {
        codeDigest: this.codeDigest(challenge.id, code),
        codeExpiresAt,
        resendAvailableAt,
        resendCount: { increment: 1 },
      },
    });
    if (count === 0) throw resendTooSoon(resendAvailableAt);
    const action = FROM_DB[challenge.action];
    await this.sendCode(admin, code, actionPhrase(action, fullName(user.firstName, user.lastName)));
    return {
      codeExpiresAt: codeExpiresAt.toISOString(),
      resendAvailableAt: resendAvailableAt.toISOString(),
    };
  }

  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<UserActionResultView> {
    const challenge = await this.openChallenge(admin, challengeId);
    const now = new Date();
    if (challenge.codeExpiresAt <= now) throw codeExpired();
    const left = await this.spendCodeAttempt(challenge.id);
    if (left === null) throw challengeExpired();
    if (!digestsMatch(challenge.codeDigest, this.codeDigest(challenge.id, code))) {
      await this.audit.recordSafely({
        action: ADMIN_USERS_AUDIT.codeFailed,
        outcome: AuditOutcome.FAILURE,
        administratorId: admin.id,
        email: admin.email,
        context,
        metadata: { userId: challenge.userId, attemptsRemaining: left },
      });
      if (left > 0) throw codeIncorrect(left);
      // Out of tries: lock the administrator's account and sign them out everywhere.
      const lockedUntil = await this.lockout.lockNow(admin.email);
      await this.prisma.adminSession.updateMany({
        where: { administratorId: admin.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'confirmation-code-locked' },
      });
      throw accountLocked(lockedUntil);
    }
    const { count } = await this.prisma.adminUserActionChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (count === 0) throw challengeExpired();

    const action = FROM_DB[challenge.action];
    const user = await this.findUser(challenge.userId);
    await this.checkAllowed(action, user);
    return this.apply(admin, action, user, challenge, now, context);
  }

  /** "Hide details": ends this administrator's view of the contact details early. */
  async hideContact(admin: AuthenticatedAdministrator, userId: string): Promise<void> {
    if (!isUuid(userId)) throw userNotFound();
    await this.prisma.adminContactReveal.deleteMany({
      where: { administratorId: admin.id, userId },
    });
  }

  async declineDeactivation(
    admin: AuthenticatedAdministrator,
    userId: string,
    message: string,
    context: RequestContext,
  ): Promise<void> {
    const user = await this.findUser(userId);
    const now = new Date();
    const { count } = await this.prisma.userDeactivationRequest.updateMany({
      where: { userId: user.id, status: DeactivationRequestStatus.PENDING },
      data: {
        status: DeactivationRequestStatus.DECLINED,
        decidedAt: now,
        decidedById: admin.id,
        declineMessage: message.trim(),
      },
    });
    if (count === 0) throw noDeactivationRequest();
    await this.audit.record({
      action: ADMIN_USERS_AUDIT.deactivationDeclined,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { userId: user.id, message: message.trim() },
    });
    this.accountEmails.deactivationDeclined(user, message.trim());
  }

  /**
   * The earlier Free/Plus switch, kept for older consoles: Plus gives a complimentary Plus with
   * no end date; Free ends their complimentary plans (a paid Stripe subscription isn't touched,
   * so they may still be on Plus). The console now uses Billing › complimentary plans. No
   * emailed code; the reason goes to the audit log. Setting the same plan again changes nothing.
   */
  async changePlan(
    admin: AuthenticatedAdministrator,
    userId: string,
    change: { readonly plan: PlanValue; readonly reason: string },
    context: RequestContext,
  ): Promise<UserPlanView> {
    const user = await this.findUser(userId);
    const plan = PLAN_FROM_API[change.plan];
    if (user.plan === plan) {
      return {
        userId: user.id,
        plan: change.plan,
        planUpdatedAt: user.planUpdatedAt?.toISOString() ?? null,
      };
    }
    if (change.plan === 'plus') {
      const plus = await this.prisma.billingPlan.findUnique({
        where: { key: 'plus' },
        select: { id: true },
      });
      if (!plus) throw planNotFound();
      await this.billing.grant(
        admin,
        { userId: user.id, planId: plus.id, days: null, reason: change.reason },
        context,
      );
    } else {
      await this.billing.endAllFor(admin, user.id, change.reason, context);
    }
    const after = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { plan: true, planUpdatedAt: true },
    });
    await this.audit.record({
      action: ADMIN_USERS_AUDIT.planChanged,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        userId: user.id,
        from: PLAN_TO_API[user.plan],
        to: PLAN_TO_API[after.plan],
        reason: change.reason.trim(),
      },
    });
    return {
      userId: user.id,
      plan: PLAN_TO_API[after.plan],
      planUpdatedAt: after.planUpdatedAt?.toISOString() ?? null,
    };
  }

  private async apply(
    admin: AuthenticatedAdministrator,
    action: UserActionKind,
    user: User,
    challenge: AdminUserActionChallenge,
    now: Date,
    context: RequestContext,
  ): Promise<UserActionResultView> {
    const auditBase = {
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
    };
    const metadata = { userId: user.id, reason: challenge.reason, details: challenge.details };
    switch (action) {
      case 'reactivate':
      case 'unblock': {
        const from = action === 'reactivate' ? UserStatus.SUSPENDED : UserStatus.BLOCKED;
        await this.changeStatus(user.id, from, {
          status: UserStatus.ACTIVE,
          restrictedAt: null,
          restrictionReason: null,
          restrictionDetails: null,
        });
        await this.audit.record({
          ...auditBase,
          action:
            action === 'reactivate' ? ADMIN_USERS_AUDIT.reactivated : ADMIN_USERS_AUDIT.unblocked,
          metadata,
        });
        if (action === 'reactivate') this.accountEmails.accountReactivated(user);
        else this.accountEmails.accountUnblocked(user);
        return { action, userId: user.id };
      }
      case 'block': {
        await this.prisma.$transaction(async (tx) => {
          const { count } = await tx.user.updateMany({
            where: { id: user.id, status: { in: [...ALLOWED_FROM.block] } },
            data: {
              status: UserStatus.BLOCKED,
              restrictedAt: now,
              restrictionReason: challenge.reason,
              restrictionDetails: challenge.details,
            },
          });
          if (count === 0) throw actionNotAllowed(user.status);
          await tx.userSession.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: now, revokedReason: 'account-blocked' },
          });
          await forgetPushOfEndedSessions(tx, user.id, { includeUnlinked: true });
          // A blocked account keeps its row, so a waiting deactivation request is dropped.
          await tx.userDeactivationRequest.deleteMany({
            where: { userId: user.id, status: DeactivationRequestStatus.PENDING },
          });
        });
        await this.audit.record({
          ...auditBase,
          action: ADMIN_USERS_AUDIT.blocked,
          metadata: {
            ...metadata,
            reasonLabel: isBlockReason(challenge.reason)
              ? BLOCK_REASON_LABELS[challenge.reason]
              : null,
          },
        });
        this.accountEmails.accountBlocked(user);
        return { action, userId: user.id };
      }
      case 'show-contact': {
        const until = new Date(now.getTime() + RULES.contactRevealMs);
        await this.prisma.adminContactReveal.create({
          data: { administratorId: admin.id, userId: user.id, expiresAt: until },
        });
        await this.audit.record({ ...auditBase, action: ADMIN_USERS_AUDIT.contactShown, metadata });
        return {
          action,
          userId: user.id,
          contact: { email: user.email, phone: user.mobileNumber, until: until.toISOString() },
        };
      }
      case 'approve-deactivation': {
        const eraseAt = addDays(now, DEACTIVATION_RULES.eraseAfterDays);
        await this.prisma.$transaction(async (tx) => {
          const decided = await tx.userDeactivationRequest.updateMany({
            where: { userId: user.id, status: DeactivationRequestStatus.PENDING },
            data: {
              status: DeactivationRequestStatus.APPROVED,
              decidedAt: now,
              decidedById: admin.id,
              eraseAt,
            },
          });
          if (decided.count === 0) throw noDeactivationRequest();
          const closed = await tx.user.updateMany({
            where: { id: user.id, status: UserStatus.ACTIVE },
            data: { status: UserStatus.DEACTIVATED },
          });
          if (closed.count === 0) throw actionNotAllowed(user.status);
          await tx.userSession.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: now, revokedReason: 'account-deactivated' },
          });
          await forgetPushOfEndedSessions(tx, user.id, { includeUnlinked: true });
        });
        await this.audit.record({
          ...auditBase,
          action: ADMIN_USERS_AUDIT.deactivationApproved,
          metadata: { ...metadata, eraseAt: eraseAt.toISOString() },
        });
        this.accountEmails.accountClosed(user, eraseAt);
        return { action, userId: user.id, eraseAt: eraseAt.toISOString() };
      }
      case 'sign-out-everywhere': {
        // Every device has to log in again; the account itself is unchanged.
        const { count } = await this.prisma.userSession.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now, revokedReason: 'signed-out-by-admin' },
        });
        await forgetPushOfEndedSessions(this.prisma, user.id, { includeUnlinked: true });
        await this.audit.record({
          ...auditBase,
          action: ADMIN_USERS_AUDIT.signedOutEverywhere,
          metadata: { ...metadata, sessionsEnded: count },
        });
        return { action, userId: user.id, sessionsEnded: count };
      }
      case 'reset-two-step': {
        // The candidate lost their authenticator app: the secret and recovery codes go, and
        // they log in with just their password (or Google or Apple) until they set it up again.
        if (!(await this.twoStep.turnOff(user.id))) throw twoStepNotOn();
        await this.audit.record({ ...auditBase, action: ADMIN_USERS_AUDIT.twoStepReset, metadata });
        this.accountEmails.twoStepReset(user, now);
        return { action, userId: user.id };
      }
    }
  }

  private async changeStatus(
    userId: string,
    from: UserStatus,
    data: Prisma.UserUpdateManyMutationInput,
  ): Promise<void> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, status: from },
      data,
    });
    if (count === 0) throw actionNotAllowed(from);
  }

  private async checkAllowed(action: UserActionKind, user: User): Promise<void> {
    if (!ALLOWED_FROM[action].includes(user.status)) throw actionNotAllowed(user.status);
    if (action === 'reset-two-step' && !(await this.twoStep.isEnabled(user.id))) {
      throw twoStepNotOn();
    }
    if (action !== 'approve-deactivation') return;
    const request = await this.prisma.userDeactivationRequest.findUnique({
      where: { userId: user.id },
      select: { status: true },
    });
    if (request?.status !== DeactivationRequestStatus.PENDING) throw noDeactivationRequest();
    const open = await this.prisma.supportTicket.findMany({
      where: { userId: user.id, status: { in: [...UNRESOLVED_STATUSES] } },
      orderBy: { number: 'asc' },
      select: { number: true },
    });
    if (open.length > 0) throw deactivationBlocked(open.map((t) => ticketReference(t.number)));
  }

  private async findUser(id: string): Promise<User> {
    const user = isUuid(id) ? await this.prisma.user.findUnique({ where: { id } }) : null;
    if (!user) throw userNotFound();
    return user;
  }

  /** Only the administrator who started it can use it, and only while it's open. */
  private async openChallenge(
    admin: AuthenticatedAdministrator,
    challengeId: string,
  ): Promise<AdminUserActionChallenge> {
    const challenge = isUuid(challengeId)
      ? await this.prisma.adminUserActionChallenge.findUnique({ where: { id: challengeId } })
      : null;
    if (
      !challenge ||
      challenge.administratorId !== admin.id ||
      challenge.consumedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attemptsRemaining <= 0
    ) {
      throw challengeExpired();
    }
    const lockedUntil = await this.lockout.lockedUntil(admin.email);
    if (lockedUntil) throw accountLocked(lockedUntil);
    return challenge;
  }

  /** Atomically spends one try. Returns what is left, or null if none was available. */
  private async spendCodeAttempt(challengeId: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ attempts_remaining: number }[]>`
      UPDATE admin_user_action_challenges
      SET attempts_remaining = attempts_remaining - 1, updated_at = now()
      WHERE id = ${challengeId}::uuid AND consumed_at IS NULL AND attempts_remaining > 0
      RETURNING attempts_remaining`;
    return rows[0]?.attempts_remaining ?? null;
  }

  private async sendCode(
    admin: AuthenticatedAdministrator,
    code: string,
    phrase: string,
  ): Promise<void> {
    const account = await this.prisma.administrator.findUnique({
      where: { id: admin.id },
      select: { firstName: true },
    });
    const message = await this.content.compose('staff.action-code', admin.email, {
      firstName: account?.firstName ?? 'there',
      code,
      action: phrase,
      minutes: String(RULES.codeTtlMs / MS_PER_MINUTE),
    });
    this.mailer.sendInBackground(message);
  }

  private codeDigest(challengeId: string, code: string): string {
    return hmacDigest(
      this.jwtSettings.admin.refreshSecret,
      `user-action-code:${challengeId}:${code}`,
    );
  }
}

/** Block keeps a reason category and details; every other action keeps the written reason. */
function actionReason(input: StartUserActionDto): { reason: string; details: string | null } {
  if (input.action === 'block') {
    return { reason: input.category ?? 'other', details: input.reason.trim() };
  }
  return { reason: input.reason.trim(), details: null };
}
