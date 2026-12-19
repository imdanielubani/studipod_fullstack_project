import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import { authConfig } from '../../../config/auth.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdminAccessRequestStatus,
  AdministratorStatus,
  type Prisma,
} from '../../../database/prisma/generated/client';
import { AdminPasswordService } from '../../authentication/admin/admin-password.service';
import {
  AdminSessionService,
  type AuthenticatedAdministrator,
} from '../../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  INVITATION_PATH,
  TEAM_AUDIT as AUDIT,
  TEAM_SESSION_REASONS,
} from '../team/admin-team.constants';
import {
  AdminTeamChallengesService,
  type TeamChallengeView,
} from '../team/admin-team-challenges.service';
import { emailTaken, invalidState, lastSuperAdmin, roleNotFound } from '../team/admin-team.errors';
import { assertCanActOn, assertCanAssign, isSuperAdmin } from '../team/team-guard-rails';
import { fullName } from '../users/admin-users-present';
import {
  ACTIVE_SUPER_ADMIN,
  AdminAdministratorsService,
  statusOf,
  type AdministratorDetailView,
  type AdministratorRecord,
} from './admin-administrators.service';

type Admin = AuthenticatedAdministrator;

export interface InviteInput {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly roleId: string;
}

export interface InvitePayload extends InviteInput {
  readonly kind: 'invite';
}
export interface RolePayload {
  readonly kind: 'change_role';
  readonly administratorId: string;
  readonly roleId: string;
  readonly reason: string;
}
export interface StatusPayload {
  readonly kind: 'suspend' | 'reactivate' | 'remove';
  readonly administratorId: string;
  readonly reason: string;
}
export type AdministratorPayload = InvitePayload | RolePayload | StatusPayload;

/** What a confirmed change did, for the dashboard to refresh. */
export interface TeamChangeResult {
  readonly purpose:
    'invite' | 'change_role' | 'suspend' | 'reactivate' | 'remove' | 'update_role' | 'delete_role';
  readonly administratorId: string | null;
  readonly roleId: string | null;
}

/** Serialises changes that could leave the console without an active Super Admin. */
const SUPER_ADMIN_LOCK = 'admin-team-super-admins';

type Tx = Prisma.TransactionClient;

/**
 * Admin users changes. Each one is checked, an emailed code is asked for, and the checks run
 * again (with the permission) when the code is confirmed. Every change is audited.
 */
@Injectable()
export class AdminAdministratorActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdminAdministratorsService,
    private readonly challenges: AdminTeamChallengesService,
    private readonly passwords: AdminPasswordService,
    private readonly sessions: AdminSessionService,
    private readonly audit: AuditLogService,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  // ---------------------------------------------------------------- invitations

  async startInvite(admin: Admin, input: InviteInput, context: RequestContext) {
    const payload = await this.checkInvite(admin, input);
    return this.challenges.start(
      admin,
      'INVITE',
      { ...payload },
      `inviting ${fullName(payload.firstName, payload.lastName)}`,
      context,
    );
  }

  async confirmedInvite(
    admin: Admin,
    payload: InvitePayload,
    context: RequestContext,
  ): Promise<TeamChangeResult> {
    const { email, firstName, lastName } = await this.checkInvite(admin, payload);
    const role = await this.loadRole(payload.roleId);
    const id = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.administrator.findUnique({ where: { email } });
      const data = {
        firstName,
        lastName,
        invitedById: admin.id,
        status: AdministratorStatus.ACTIVE,
        passwordHash: null,
        passwordChangedAt: null,
        removedAt: null,
        suspendedAt: null,
        suspendedReason: null,
      };
      const record = existing
        ? await tx.administrator.update({ where: { id: existing.id }, data })
        : await tx.administrator.create({ data: { email, ...data } });
      await tx.administratorRole.deleteMany({ where: { administratorId: record.id } });
      await tx.administratorRole.create({
        data: { administratorId: record.id, roleId: role.id, assignedById: admin.id },
      });
      return record.id;
    });
    await this.passwords.issueSetupLink(id, INVITATION_PATH);
    await this.record(admin, AUDIT.invited, context, {
      targetAdministratorId: id,
      name: fullName(firstName, lastName),
      email,
      roleId: role.id,
      roleName: role.name,
    });
    return { purpose: 'invite', administratorId: id, roleId: role.id };
  }

  async resendInvite(admin: Admin, id: string, context: RequestContext) {
    const target = await this.invitedTarget(admin, id);
    await this.passwords.issueSetupLink(target.id, INVITATION_PATH);
    await this.record(admin, AUDIT.invitationResent, context, {
      targetAdministratorId: target.id,
      name: fullName(target.firstName, target.lastName),
    });
    return this.administrators.detail(admin, target.id);
  }

  /** Withdraws an invitation that hasn't been accepted: the account is deleted. */
  async revokeInvite(admin: Admin, id: string, context: RequestContext): Promise<void> {
    const target = await this.invitedTarget(admin, id);
    const { count } = await this.prisma.administrator.deleteMany({
      where: { id: target.id, passwordHash: null, lastSignInAt: null },
    });
    if (count === 0) throw invalidState('This invitation was already accepted.');
    await this.record(admin, AUDIT.invitationRevoked, context, {
      targetAdministratorId: target.id,
      name: fullName(target.firstName, target.lastName),
      email: target.email,
    });
  }

  // ---------------------------------------------------------------- role and status

  async startChangeRole(
    admin: Admin,
    id: string,
    input: { roleId: string; reason: string },
    context: RequestContext,
  ): Promise<TeamChallengeView> {
    const target = await this.checkChangeRole(admin, id, input.roleId);
    return this.challenges.start(
      admin,
      'CHANGE_ROLE',
      { kind: 'change_role', administratorId: id, ...input },
      `changing the role of ${fullName(target.firstName, target.lastName)}`,
      context,
    );
  }

  async confirmedChangeRole(
    admin: Admin,
    payload: RolePayload,
    context: RequestContext,
  ): Promise<TeamChangeResult> {
    const role = await this.loadRole(payload.roleId);
    const target = await this.prisma.$transaction(async (tx) => {
      await this.lockSuperAdmins(tx);
      const found = await this.checkChangeRole(admin, payload.administratorId, payload.roleId, tx);
      await tx.administratorRole.deleteMany({ where: { administratorId: found.id } });
      await tx.administratorRole.create({
        data: { administratorId: found.id, roleId: role.id, assignedById: admin.id },
      });
      // Someone who asked for access has it now.
      await tx.adminAccessRequest.updateMany({
        where: { administratorId: found.id, status: AdminAccessRequestStatus.PENDING },
        data: { status: AdminAccessRequestStatus.APPROVED },
      });
      return found;
    });
    await this.record(admin, AUDIT.roleChanged, context, {
      targetAdministratorId: target.id,
      name: fullName(target.firstName, target.lastName),
      roleId: role.id,
      roleName: role.name,
      previousRoles: target.roles.map(({ role: r }) => r.name),
      reason: payload.reason,
    });
    return { purpose: 'change_role', administratorId: target.id, roleId: role.id };
  }

  async startStatusChange(
    admin: Admin,
    kind: StatusPayload['kind'],
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<TeamChallengeView> {
    const target = await this.checkStatusChange(admin, kind, id);
    const purpose =
      kind === 'suspend' ? 'SUSPEND' : kind === 'reactivate' ? 'REACTIVATE' : 'REMOVE';
    const verb =
      kind === 'suspend' ? 'suspending' : kind === 'reactivate' ? 'reactivating' : 'removing';
    return this.challenges.start(
      admin,
      purpose,
      { kind, administratorId: id, reason },
      `${verb} ${fullName(target.firstName, target.lastName)}`,
      context,
    );
  }

  async confirmedStatusChange(
    admin: Admin,
    payload: StatusPayload,
    context: RequestContext,
  ): Promise<TeamChangeResult> {
    const { kind, administratorId: id, reason } = payload;
    const now = new Date();
    const target = await this.prisma.$transaction(async (tx) => {
      await this.lockSuperAdmins(tx);
      const found = await this.checkStatusChange(admin, kind, id, tx);
      if (kind === 'reactivate') {
        await tx.administrator.update({
          where: { id },
          data: { status: AdministratorStatus.ACTIVE, suspendedAt: null, suspendedReason: null },
        });
        return found;
      }
      if (kind === 'suspend') {
        await tx.administrator.update({
          where: { id },
          data: { status: AdministratorStatus.DISABLED, suspendedAt: now, suspendedReason: reason },
        });
      } else {
        await tx.administratorRole.deleteMany({ where: { administratorId: id } });
        await tx.adminAccessRequest.updateMany({
          where: { administratorId: id, status: AdminAccessRequestStatus.PENDING },
          data: { status: AdminAccessRequestStatus.REJECTED },
        });
        await tx.administrator.update({
          where: { id },
          data: {
            status: AdministratorStatus.DISABLED,
            removedAt: now,
            suspendedAt: null,
            suspendedReason: null,
          },
        });
      }
      // Codes they were about to confirm stop working too.
      await tx.adminTeamChallenge.updateMany({
        where: { administratorId: id, consumedAt: null },
        data: { consumedAt: now },
      });
      return found;
    });
    const signedOut =
      kind === 'reactivate'
        ? 0
        : await this.sessions.revokeAllSessions(
            id,
            kind === 'suspend' ? TEAM_SESSION_REASONS.suspended : TEAM_SESSION_REASONS.removed,
          );
    const action =
      kind === 'suspend'
        ? AUDIT.suspended
        : kind === 'reactivate'
          ? AUDIT.reactivated
          : AUDIT.removed;
    await this.record(admin, action, context, {
      targetAdministratorId: id,
      name: fullName(target.firstName, target.lastName),
      reason,
      ...(kind === 'reactivate' ? {} : { sessionsEnded: signedOut }),
    });
    return { purpose: kind, administratorId: id, roleId: null };
  }

  // ---------------------------------------------------------------- checks

  private async checkInvite(admin: Admin, input: InviteInput): Promise<InvitePayload> {
    const email = input.email.trim().toLowerCase();
    if (!email.endsWith(`@${this.auth.adminEmailDomain}`)) {
      throw new ApiException({
        status: HttpStatus.BAD_REQUEST,
        code: COMMON_ERROR_CODES.validationFailed,
        message: 'Some fields are missing or invalid.',
        details: [
          { field: 'email', issue: `Use a work address ending in @${this.auth.adminEmailDomain}.` },
        ],
      });
    }
    const existing = await this.prisma.administrator.findUnique({
      where: { email },
      select: { removedAt: true },
    });
    if (existing && !existing.removedAt) throw emailTaken();
    assertCanAssign(admin, await this.loadRole(input.roleId));
    return {
      kind: 'invite',
      email,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      roleId: input.roleId,
    };
  }

  private async checkChangeRole(
    admin: Admin,
    id: string,
    roleId: string,
    tx?: Tx,
  ): Promise<AdministratorRecord> {
    const target = await this.administrators.find(id);
    const roleKeys = target.roles.map(({ role }) => role.key);
    assertCanActOn(admin, { id, roles: roleKeys });
    const role = await this.loadRole(roleId);
    assertCanAssign(admin, role);
    const status = statusOf(target);
    if (status === 'suspended') throw invalidState('Reactivate this administrator first.');
    if (roleKeys.length === 1 && target.roles[0]?.role.id === roleId) {
      throw invalidState('They already have this role.');
    }
    if (isSuperAdmin(roleKeys) && !isSuperAdmin([role.key]) && status === 'active') {
      await this.assertAnotherSuperAdmin(id, tx);
    }
    return target;
  }

  private async checkStatusChange(
    admin: Admin,
    kind: StatusPayload['kind'],
    id: string,
    tx?: Tx,
  ): Promise<AdministratorRecord> {
    const target = await this.administrators.find(id);
    const roleKeys = target.roles.map(({ role }) => role.key);
    assertCanActOn(admin, { id, roles: roleKeys });
    const status = statusOf(target);
    if (status === 'invited') {
      throw invalidState('This person hasn’t accepted their invitation. Withdraw it instead.');
    }
    if (kind === 'suspend' && status === 'suspended') {
      throw invalidState('This administrator is already suspended.');
    }
    if (kind === 'reactivate' && status !== 'suspended') {
      throw invalidState('This administrator isn’t suspended.');
    }
    if (kind !== 'reactivate' && isSuperAdmin(roleKeys) && status === 'active') {
      await this.assertAnotherSuperAdmin(id, tx);
    }
    return target;
  }

  private async invitedTarget(admin: Admin, id: string): Promise<AdministratorRecord> {
    const target = await this.administrators.find(id);
    const roleKeys = target.roles.map(({ role }) => role.key);
    if (isSuperAdmin(roleKeys) && !isSuperAdmin(admin.roles)) {
      assertCanActOn(admin, { id, roles: roleKeys });
    }
    if (statusOf(target) !== 'invited') {
      throw invalidState('This invitation was already accepted.');
    }
    return target;
  }

  private async assertAnotherSuperAdmin(id: string, tx?: Tx): Promise<void> {
    const others = await (tx ?? this.prisma).administrator.count({
      where: { ...ACTIVE_SUPER_ADMIN, id: { not: id } },
    });
    if (others === 0) throw lastSuperAdmin();
  }

  private async lockSuperAdmins(tx: Tx): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${SUPER_ADMIN_LOCK}))`;
  }

  private async loadRole(roleId: string) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: { select: { key: true } } } } },
    });
    if (!role) throw roleNotFound();
    return {
      id: role.id,
      key: role.key,
      name: role.name,
      isSystem: role.isSystem,
      permissionKeys: role.permissions.map(({ permission }) => permission.key),
    };
  }

  private record(
    admin: Admin,
    action: string,
    context: RequestContext,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata,
    });
  }
}

export type { AdministratorDetailView };
