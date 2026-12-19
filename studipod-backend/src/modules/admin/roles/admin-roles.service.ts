import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { SENSITIVE_PERMISSION_KEYS, type PermissionKey } from '../permissions/permission-catalogue';
import { permissionGroups, type PermissionGroupView } from '../permissions/permission-groups';
import { TEAM_AUDIT as AUDIT, TEAM_RULES as RULES } from '../team/admin-team.constants';
import {
  AdminTeamChallengesService,
  type TeamChallengeView,
} from '../team/admin-team-challenges.service';
import {
  permissionNotHeld,
  roleInUse,
  roleNameTaken,
  roleNotFound,
} from '../team/admin-team.errors';
import { assertCanAssign, assertCanEditRole, notHeld, roleKeyFrom } from '../team/team-guard-rails';

type Admin = AuthenticatedAdministrator;

export interface RoleRowView {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly memberCount: number;
  readonly permissionCount: number;
  readonly sensitivePermissionCount: number;
  readonly updatedAt: string;
  readonly isYours: boolean;
}

export interface RoleDetailView extends RoleRowView {
  readonly permissions: string[];
  readonly can: { readonly edit: boolean; readonly delete: boolean };
}

export interface RolePage {
  readonly items: RoleRowView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface RoleInput {
  readonly name: string;
  readonly description?: string | null;
  readonly permissions: readonly string[];
}

export interface UpdateRolePayload extends RoleInput {
  readonly kind: 'update_role';
  readonly roleId: string;
  readonly reason: string;
}

export interface DeleteRolePayload {
  readonly kind: 'delete_role';
  readonly roleId: string;
  readonly reason: string;
  readonly reassignToRoleId: string | null;
}

const INCLUDE = {
  permissions: { include: { permission: { select: { key: true } } } },
  _count: { select: { administrators: true } },
} as const satisfies Prisma.RoleInclude;

type RoleRecord = Prisma.RoleGetPayload<{ include: typeof INCLUDE }>;

const keysOf = (role: RoleRecord): string[] =>
  role.permissions.map(({ permission }) => permission.key).sort();

const facts = (role: RoleRecord) => ({
  key: role.key,
  isSystem: role.isSystem,
  permissionKeys: keysOf(role),
});

/**
 * Admin & Security › Roles & permissions. Built-in roles are read-only; a new role needs no
 * code (nobody has it yet), editing and deleting one do. Every change is audited and takes
 * effect on the members' next request (permissions are read from the database each time).
 */
@Injectable()
export class AdminRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly challenges: AdminTeamChallengesService,
    private readonly audit: AuditLogService,
  ) {}

  async list(
    viewer: Admin,
    query: { q?: string; page?: number; pageSize?: number },
  ): Promise<RolePage> {
    const where: Prisma.RoleWhereInput = query.q
      ? { name: { contains: query.q, mode: 'insensitive' } }
      : {};
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.pageSize;
    const [total, roles] = await Promise.all([
      this.prisma.role.count({ where }),
      this.prisma.role.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: roles.map((role) => row(role, viewer)), total, page, pageSize };
  }

  catalogue(): { groups: PermissionGroupView[]; total: number } {
    const groups = permissionGroups();
    return { groups, total: groups.reduce((sum, group) => sum + group.permissions.length, 0) };
  }

  async detail(viewer: Admin, id: string): Promise<RoleDetailView> {
    const role = await this.find(id);
    const manage = viewer.permissions.includes('admins.manage');
    const editable = manage && !role.isSystem && !viewer.roles.includes(role.key);
    return {
      ...row(role, viewer),
      permissions: keysOf(role),
      can: { edit: editable, delete: editable },
    };
  }

  async create(viewer: Admin, input: RoleInput, context: RequestContext): Promise<RoleDetailView> {
    const permissions = [...new Set(input.permissions)].sort();
    const missing = notHeld(viewer, permissions);
    if (missing.length > 0) throw permissionNotHeld(missing);
    const name = input.name.trim();
    await this.assertNameFree(name);
    const key = await this.freeKey(roleKeyFrom(name));
    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: { key, name, description: input.description?.trim() || null },
      });
      await this.setPermissions(tx, created.id, permissions);
      return created;
    });
    await this.record(viewer, AUDIT.roleCreated, context, {
      roleId: role.id,
      roleName: name,
      permissions,
    });
    return this.detail(viewer, role.id);
  }

  async startUpdate(
    viewer: Admin,
    id: string,
    input: RoleInput & { reason: string },
    context: RequestContext,
  ): Promise<TeamChallengeView> {
    const role = await this.checkUpdate(viewer, id, input);
    return this.challenges.start(
      viewer,
      'UPDATE_ROLE',
      {
        kind: 'update_role',
        roleId: id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        permissions: [...new Set(input.permissions)].sort(),
        reason: input.reason,
      },
      `editing the role ${role.name}`,
      context,
    );
  }

  async confirmedUpdate(viewer: Admin, payload: UpdateRolePayload, context: RequestContext) {
    const role = await this.checkUpdate(viewer, payload.roleId, payload);
    const before = keysOf(role);
    await this.prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: role.id },
        data: { name: payload.name, description: payload.description ?? null },
      });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      await this.setPermissions(tx, role.id, payload.permissions);
    });
    await this.record(viewer, AUDIT.roleUpdated, context, {
      roleId: role.id,
      roleName: payload.name,
      ...(payload.name !== role.name ? { previousName: role.name } : {}),
      added: payload.permissions.filter((key) => !before.includes(key)),
      removed: before.filter((key) => !payload.permissions.includes(key)),
      members: role._count.administrators,
      reason: payload.reason,
    });
    return { purpose: 'update_role' as const, administratorId: null, roleId: role.id };
  }

  async startDelete(
    viewer: Admin,
    id: string,
    input: { reason: string; reassignToRoleId?: string | null },
    context: RequestContext,
  ): Promise<TeamChallengeView> {
    const role = await this.checkDelete(viewer, id, input.reassignToRoleId ?? null);
    return this.challenges.start(
      viewer,
      'DELETE_ROLE',
      {
        kind: 'delete_role',
        roleId: id,
        reason: input.reason,
        reassignToRoleId: input.reassignToRoleId ?? null,
      },
      `deleting the role ${role.name}`,
      context,
    );
  }

  async confirmedDelete(viewer: Admin, payload: DeleteRolePayload, context: RequestContext) {
    const role = await this.checkDelete(viewer, payload.roleId, payload.reassignToRoleId);
    const target = payload.reassignToRoleId;
    const moved = await this.prisma.$transaction(async (tx) => {
      const members = await tx.administratorRole.findMany({
        where: { roleId: role.id },
        select: { administratorId: true },
      });
      if (members.length > 0 && !target) throw roleInUse(members.length);
      if (target) {
        await tx.administratorRole.createMany({
          data: members.map((m) => ({
            administratorId: m.administratorId,
            roleId: target,
            assignedById: viewer.id,
          })),
          skipDuplicates: true,
        });
      }
      await tx.administratorRole.deleteMany({ where: { roleId: role.id } });
      await tx.role.delete({ where: { id: role.id } });
      return members.length;
    });
    await this.record(viewer, AUDIT.roleDeleted, context, {
      roleId: role.id,
      roleName: role.name,
      members: moved,
      ...(target ? { movedToRoleId: target } : {}),
      reason: payload.reason,
    });
    return { purpose: 'delete_role' as const, administratorId: null, roleId: role.id };
  }

  // ---------------------------------------------------------------- checks and helpers

  private async checkUpdate(viewer: Admin, id: string, input: RoleInput): Promise<RoleRecord> {
    const role = await this.find(id);
    assertCanEditRole(viewer, facts(role), input.permissions);
    const name = input.name.trim();
    if (name.toLowerCase() !== role.name.toLowerCase()) await this.assertNameFree(name, id);
    return role;
  }

  private async checkDelete(
    viewer: Admin,
    id: string,
    reassignToRoleId: string | null,
  ): Promise<RoleRecord> {
    const role = await this.find(id);
    assertCanEditRole(viewer, facts(role));
    const members = role._count.administrators;
    if (members > 0 && !reassignToRoleId) throw roleInUse(members);
    if (reassignToRoleId) {
      if (reassignToRoleId === id) throw roleInUse(members);
      assertCanAssign(viewer, facts(await this.find(reassignToRoleId)));
    }
    return role;
  }

  private async find(id: string): Promise<RoleRecord> {
    const role = isUuid(id)
      ? await this.prisma.role.findUnique({ where: { id }, include: INCLUDE })
      : null;
    if (!role) throw roleNotFound();
    return role;
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.role.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (clash) throw roleNameTaken();
  }

  /** "content-lead", then "content-lead-2", "content-lead-3"… */
  private async freeKey(base: string): Promise<string> {
    const taken = new Set(
      (
        await this.prisma.role.findMany({
          where: { key: { startsWith: base } },
          select: { key: true },
        })
      ).map((role) => role.key),
    );
    if (!taken.has(base)) return base;
    for (let n = 2; ; n += 1) {
      const key = `${base}-${n}`;
      if (!taken.has(key)) return key;
    }
  }

  private async setPermissions(
    tx: Prisma.TransactionClient,
    roleId: string,
    keys: readonly string[],
  ): Promise<void> {
    const permissions = await tx.permission.findMany({
      where: { key: { in: [...keys] } },
      select: { id: true },
    });
    await tx.rolePermission.createMany({
      data: permissions.map((permission) => ({ roleId, permissionId: permission.id })),
      skipDuplicates: true,
    });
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

function row(role: RoleRecord, viewer: Admin): RoleRowView {
  const keys = keysOf(role);
  return {
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    memberCount: role._count.administrators,
    permissionCount: keys.length,
    sensitivePermissionCount: keys.filter((key) =>
      SENSITIVE_PERMISSION_KEYS.has(key as PermissionKey),
    ).length,
    updatedAt: role.updatedAt.toISOString(),
    isYours: viewer.roles.includes(role.key),
  };
}
