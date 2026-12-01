import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { RequestContext } from '../../../common/utils/request-context';
import { generateOpaqueToken, hmacDigest } from '../../../common/utils/secure-token';
import { appConfig } from '../../../config/app.config';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdministratorStatus,
  type Administrator,
  type AdminPasswordResetToken,
} from '../../../database/prisma/generated/client';
import { AdministratorsService } from '../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../admin/audit-logs/audit-log.service';
import { EmailService } from '../../email/email.service';
import { PasswordHasher } from '../password/password-hasher.service';
import { PasswordPolicy } from '../password/password-policy.service';
import {
  ADMIN_AUTH_AUDIT,
  ADMIN_AUTH_RULES,
  SESSION_REVOKED_REASONS,
} from './admin-auth.constants';
import { AdminAuthEmails } from './admin-auth.emails';
import { passwordPolicyViolation, resetLinkInvalid } from './admin-auth.errors';
import { AdminSessionService } from './admin-session.service';
import { normaliseEmail } from './admin-sign-in.service';
import { SignInLockoutService } from './sign-in-lockout.service';

type ResetTokenWithAdministrator = AdminPasswordResetToken & { administrator: Administrator };

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

function describeDuration(ms: number): string {
  return ms >= MS_PER_HOUR ? `${ms / MS_PER_HOUR} hours` : `${ms / MS_PER_MINUTE} minutes`;
}

/** Forgotten passwords, reset links and first-time setup links. */
@Injectable()
export class AdminPasswordService {
  private readonly logger = new Logger(AdminPasswordService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdministratorsService,
    private readonly hasher: PasswordHasher,
    private readonly policy: PasswordPolicy,
    private readonly sessions: AdminSessionService,
    private readonly lockout: SignInLockoutService,
    private readonly audit: AuditLogService,
    private readonly email: EmailService,
    private readonly emails: AdminAuthEmails,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {}

  /**
   * Always succeeds from the caller's point of view, whether or not the account
   * exists. The work runs after the response so timing reveals nothing.
   */
  forgotPassword(input: { email: string }, context: RequestContext): void {
    const email = normaliseEmail(input.email);
    this.sendResetLink(email, context).catch((error: unknown) => {
      this.logger.error(
        'Password reset request could not be processed',
        error instanceof Error ? error.stack : String(error),
      );
    });
  }

  async validateResetToken(input: { token: string }): Promise<{ email: string }> {
    const token = await this.usableToken(input.token);
    return { email: token.administrator.email };
  }

  async resetPassword(
    input: { token: string; password: string },
    context: RequestContext,
  ): Promise<void> {
    const token = await this.usableToken(input.token);
    const { administrator } = token;
    const history = await this.prisma.adminPasswordHistory.findMany({
      where: { administratorId: administrator.id },
      orderBy: { createdAt: 'desc' },
      take: ADMIN_AUTH_RULES.passwordHistorySize,
      select: { passwordHash: true },
    });
    const previousHashes = [
      ...(administrator.passwordHash ? [administrator.passwordHash] : []),
      ...history.map((entry) => entry.passwordHash),
    ];

    const violation = await this.policy.firstViolation(input.password, {
      email: administrator.email,
      firstName: administrator.firstName,
      lastName: administrator.lastName,
      previousHashes,
    });
    if (violation) {
      await this.audit.recordSafely({
        action: ADMIN_AUTH_AUDIT.passwordRejected,
        outcome: AuditOutcome.FAILURE,
        administratorId: administrator.id,
        email: administrator.email,
        context,
        metadata: { rule: violation },
      });
      throw passwordPolicyViolation(violation);
    }

    const passwordHash = await this.hasher.hash(input.password);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.adminPasswordResetToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 0) throw resetLinkInvalid();
      await tx.adminPasswordResetToken.updateMany({
        where: { administratorId: administrator.id, usedAt: null },
        data: { usedAt: now },
      });
      if (administrator.passwordHash) {
        await tx.adminPasswordHistory.create({
          data: { administratorId: administrator.id, passwordHash: administrator.passwordHash },
        });
      }
      await tx.administrator.update({
        where: { id: administrator.id },
        data: { passwordHash, passwordChangedAt: now },
      });
      await tx.adminSignInChallenge.updateMany({
        where: { administratorId: administrator.id, consumedAt: null },
        data: { consumedAt: now },
      });
    });

    await this.sessions.revokeAllSessions(
      administrator.id,
      SESSION_REVOKED_REASONS.passwordChanged,
    );
    await this.lockout.clearFailures(administrator.email);
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.passwordChanged,
      outcome: AuditOutcome.SUCCESS,
      administratorId: administrator.id,
      email: administrator.email,
      context,
    });
    this.email.sendInBackground(await this.emails.passwordChanged(administrator, now));
  }

  /**
   * Emails a new administrator a one-time link to set their first password.
   * Returns the link so the command-line tool can print it locally.
   */
  async issueSetupLink(administratorId: string): Promise<string> {
    const administrator = await this.prisma.administrator.findUniqueOrThrow({
      where: { id: administratorId },
    });
    const url = await this.createLink(administrator, ADMIN_AUTH_RULES.setupLinkTtlMs);
    await this.email.send(
      await this.emails.passwordLink(
        administrator,
        url,
        'setup',
        describeDuration(ADMIN_AUTH_RULES.setupLinkTtlMs),
      ),
    );
    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.setupLinkIssued,
      outcome: AuditOutcome.SUCCESS,
      administratorId: administrator.id,
      email: administrator.email,
    });
    return url;
  }

  private async sendResetLink(email: string, context: RequestContext): Promise<void> {
    const found = await this.administrators.findByEmail(email);
    const account = found?.account;
    const eligible = account?.status === AdministratorStatus.ACTIVE;
    const underLimit = eligible ? await this.lockout.allowResetEmail(email) : false;

    // An account that never set a password gets a fresh setup link instead of a
    // reset link. Only the newest link works, and it goes to the same inbox.
    const kind = account && !account.passwordHash ? 'setup' : 'reset';
    const sent = eligible && underLimit;
    await this.audit.record({
      action: ADMIN_AUTH_AUDIT.resetRequested,
      outcome: sent ? AuditOutcome.SUCCESS : AuditOutcome.FAILURE,
      administratorId: account?.id ?? null,
      email,
      context,
      metadata: {
        sent,
        ...(sent ? { kind } : {}),
        ...(eligible && !underLimit ? { limited: true } : {}),
      },
    });
    if (!account || !sent) return;

    const ttlMs =
      kind === 'setup' ? ADMIN_AUTH_RULES.setupLinkTtlMs : ADMIN_AUTH_RULES.resetTokenTtlMs;
    const url = await this.createLink(account, ttlMs);
    await this.email.send(
      await this.emails.passwordLink(account, url, kind, describeDuration(ttlMs)),
    );
  }

  private async createLink(administrator: Administrator, ttlMs: number): Promise<string> {
    const raw = generateOpaqueToken();
    const now = new Date();
    await this.prisma.$transaction([
      // Only the newest link works.
      this.prisma.adminPasswordResetToken.updateMany({
        where: { administratorId: administrator.id, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.adminPasswordResetToken.create({
        data: {
          administratorId: administrator.id,
          tokenDigest: this.digest(raw),
          expiresAt: new Date(now.getTime() + ttlMs),
        },
      }),
    ]);
    const url = new URL('/reset-password', this.app.adminDashboardUrl);
    url.searchParams.set('token', raw);
    return url.toString();
  }

  private async usableToken(rawToken: string): Promise<ResetTokenWithAdministrator> {
    const token = await this.prisma.adminPasswordResetToken.findUnique({
      where: { tokenDigest: this.digest(rawToken) },
      include: { administrator: true },
    });
    if (
      !token ||
      token.usedAt ||
      token.expiresAt <= new Date() ||
      token.administrator.status !== AdministratorStatus.ACTIVE
    ) {
      throw resetLinkInvalid();
    }
    return token;
  }

  private digest(rawToken: string): string {
    return hmacDigest(this.jwtSettings.admin.refreshSecret, `password-reset:${rawToken}`);
  }
}
