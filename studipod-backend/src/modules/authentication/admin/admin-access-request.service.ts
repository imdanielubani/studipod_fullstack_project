import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { RequestContext } from '../../../common/utils/request-context';
import { appConfig } from '../../../config/app.config';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdminAccessRequestStatus,
  AdministratorStatus,
} from '../../../database/prisma/generated/client';
import {
  AdministratorsService,
  type AdministratorWithAccess,
} from '../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../admin/audit-logs/audit-log.service';
import { EmailService } from '../../email/email.service';
import { ADMIN_AUTH_AUDIT, ADMIN_AUTH_RULES } from './admin-auth.constants';
import { AdminAuthEmails } from './admin-auth.emails';
import { accessRequestInvalid } from './admin-auth.errors';

const MS_PER_SECOND = 1000;

/**
 * "Request access" for staff whose password is correct but who hold no admin
 * role. The sign-in response carries a short-lived signed token; presenting it
 * creates one pending request and notifies the Super Admins.
 */
@Injectable()
export class AdminAccessRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly administrators: AdministratorsService,
    private readonly audit: AuditLogService,
    private readonly email: EmailService,
    private readonly emails: AdminAuthEmails,
    @Inject(jwtConfig.KEY) private readonly jwtSettings: ConfigType<typeof jwtConfig>,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {}

  issueToken(administratorId: string): Promise<string> {
    return this.jwt.signAsync(
      { purpose: 'access-request' },
      {
        secret: this.jwtSettings.admin.accessSecret,
        algorithm: 'HS512',
        audience: this.audience(),
        issuer: this.jwtSettings.issuer,
        subject: administratorId,
        expiresIn: Math.floor(ADMIN_AUTH_RULES.accessRequestTokenTtlMs / MS_PER_SECOND),
      },
    );
  }

  async requestAccess(token: string, context: RequestContext): Promise<void> {
    const administrator = await this.resolve(token);
    const { account } = administrator;

    // Lock the administrator row so concurrent requests cannot both create one.
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM administrators WHERE id = ${account.id}::uuid FOR UPDATE`;
      const pending = await tx.adminAccessRequest.findFirst({
        where: { administratorId: account.id, status: AdminAccessRequestStatus.PENDING },
        select: { id: true },
      });
      if (pending) return false;
      await tx.adminAccessRequest.create({ data: { administratorId: account.id } });
      return true;
    });
    if (!created) return;

    await this.audit.recordSafely({
      action: ADMIN_AUTH_AUDIT.accessRequested,
      outcome: AuditOutcome.SUCCESS,
      administratorId: account.id,
      email: account.email,
      context,
    });

    const superAdmins = await this.administrators.findActiveSuperAdmins();
    for (const recipient of superAdmins) {
      this.email.sendInBackground(
        await this.emails.accessRequestAlert(recipient, account, this.app.adminDashboardUrl),
      );
    }
  }

  private async resolve(token: string): Promise<AdministratorWithAccess> {
    let subject: unknown;
    try {
      ({ sub: subject } = await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        secret: this.jwtSettings.admin.accessSecret,
        algorithms: ['HS512'],
        audience: this.audience(),
        issuer: this.jwtSettings.issuer,
      }));
    } catch {
      throw accessRequestInvalid();
    }
    if (typeof subject !== 'string') throw accessRequestInvalid();

    const administrator = await this.administrators.findById(subject);
    if (
      !administrator ||
      administrator.account.status !== AdministratorStatus.ACTIVE ||
      administrator.roles.length > 0
    ) {
      throw accessRequestInvalid();
    }
    return administrator;
  }

  private audience(): string {
    return `${this.jwtSettings.admin.audience}:access-request`;
  }
}
