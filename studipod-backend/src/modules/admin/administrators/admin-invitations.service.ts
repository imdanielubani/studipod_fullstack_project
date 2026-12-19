import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { resetLinkInvalid } from '../../authentication/admin/admin-auth.errors';
import { AdminPasswordService } from '../../authentication/admin/admin-password.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { TEAM_AUDIT } from '../team/admin-team.constants';
import { fullName } from '../users/admin-users-present';

export interface InvitationView {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  /** Role names, A to Z. */
  readonly roles: string[];
  readonly invitedBy: string | null;
  readonly expiresAt: string;
}

/**
 * The public page an invitation email opens: who it is for, then choosing a password. Only
 * links for accounts that have never set a password count as invitations; everything else
 * answers RESET_LINK_INVALID, like a used or expired link.
 */
@Injectable()
export class AdminInvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: AdminPasswordService,
    private readonly audit: AuditLogService,
  ) {}

  async validate(token: string): Promise<InvitationView> {
    const { administrator, expiresAt } = await this.invitation(token);
    const [roles, inviter] = await Promise.all([
      this.prisma.role.findMany({
        where: { administrators: { some: { administratorId: administrator.id } } },
        select: { name: true },
        orderBy: { name: 'asc' },
      }),
      administrator.invitedById
        ? this.prisma.administrator.findUnique({
            where: { id: administrator.invitedById },
            select: { firstName: true, lastName: true },
          })
        : null,
    ]);
    return {
      email: administrator.email,
      firstName: administrator.firstName,
      lastName: administrator.lastName,
      roles: roles.map((role) => role.name),
      invitedBy: inviter ? fullName(inviter.firstName, inviter.lastName) : null,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /** Sets the first password (the password rules apply) and uses up the link. */
  async accept(token: string, password: string, context: RequestContext): Promise<void> {
    const { administrator } = await this.invitation(token);
    await this.passwords.resetPassword({ token, password }, context);
    await this.audit.recordSafely({
      action: TEAM_AUDIT.invitationAccepted,
      outcome: AuditOutcome.SUCCESS,
      administratorId: administrator.id,
      email: administrator.email,
      context,
      metadata: {
        targetAdministratorId: administrator.id,
        name: fullName(administrator.firstName, administrator.lastName),
      },
    });
  }

  private async invitation(token: string) {
    const link = await this.passwords.inspectLink(token);
    if (link.administrator.passwordHash || link.administrator.removedAt) throw resetLinkInvalid();
    return link;
  }
}
