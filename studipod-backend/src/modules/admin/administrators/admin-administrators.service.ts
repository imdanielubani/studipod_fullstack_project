import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { describeDevice } from '../../../common/utils/client-device';
import { jwtConfig } from '../../../config/jwt.config';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdminAccessRequestStatus,
  AdministratorStatus,
  AuditOutcome,
  type Prisma,
} from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { asMetadata, summarise } from '../audit-logs/audit-log-views';
import { SUPER_ADMIN_ROLE } from '../permissions/permission-catalogue';
import {
  TEAM_RULES as RULES,
  type AdministratorFilter,
  type AdministratorListStatus,
} from '../team/admin-team.constants';
import { administratorNotFound } from '../team/admin-team.errors';
import { isSuperAdmin } from '../team/team-guard-rails';
import { fullName, initialsOf } from '../users/admin-users-present';

export interface AdministratorRoleView {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly isSystem: boolean;
}

export interface AdministratorRowView {
  readonly id: string;
  readonly fullName: string;
  readonly initials: string;
  readonly email: string;
  readonly photoUrl: string | null;
  readonly jobTitle: string | null;
  readonly status: AdministratorListStatus;
  readonly roles: AdministratorRoleView[];
  readonly invite: { readonly expiresAt: string; readonly expired: boolean } | null;
  readonly lastSignInAt: string | null;
  readonly lastActiveAt: string | null;
  readonly createdAt: string;
  readonly isYou: boolean;
}

export interface AdministratorActionsView {
  readonly changeRole: boolean;
  readonly suspend: boolean;
  readonly reactivate: boolean;
  readonly remove: boolean;
  readonly resendInvite: boolean;
  readonly revokeInvite: boolean;
}

export interface AdministratorDetailView extends AdministratorRowView {
  readonly permissions: string[];
  readonly invitedBy: { readonly id: string; readonly fullName: string } | null;
  readonly suspendedAt: string | null;
  readonly suspendedReason: string | null;
  readonly accessRequested: boolean;
  readonly sessions: {
    readonly id: string;
    readonly device: string | null;
    readonly ipAddress: string | null;
    readonly location: string | null;
    readonly createdAt: string;
    readonly lastUsedAt: string;
  }[];
  readonly recentActivity: {
    readonly id: string;
    readonly summary: string;
    readonly outcome: 'success' | 'failure';
    readonly createdAt: string;
  }[];
  readonly can: AdministratorActionsView;
}

export interface AdministratorPage {
  readonly items: AdministratorRowView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: {
    readonly all: number;
    readonly active: number;
    readonly invited: number;
    readonly suspended: number;
    readonly noRole: number;
  };
}

export interface AdministratorListQuery {
  readonly q?: string;
  readonly status?: AdministratorFilter;
  readonly roleId?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export const ROW_INCLUDE = {
  roles: { include: { role: { select: { id: true, key: true, name: true, isSystem: true } } } },
  passwordResetTokens: {
    where: { usedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { expiresAt: true },
  },
} as const satisfies Prisma.AdministratorInclude;

export type AdministratorRecord = Prisma.AdministratorGetPayload<{ include: typeof ROW_INCLUDE }>;

/** Every listed account: removed administrators are left out everywhere. */
const LISTED: Prisma.AdministratorWhereInput = { removedAt: null };

export const STATUS_WHERE: Record<AdministratorListStatus, Prisma.AdministratorWhereInput> = {
  active: {
    status: AdministratorStatus.ACTIVE,
    passwordHash: { not: null },
    roles: { some: {} },
  },
  invited: { status: AdministratorStatus.ACTIVE, passwordHash: null },
  suspended: { status: AdministratorStatus.DISABLED },
  no_role: {
    status: AdministratorStatus.ACTIVE,
    passwordHash: { not: null },
    roles: { none: {} },
  },
};

/** Super Admins who can sign in now (invited ones don't count until they set a password). */
export const ACTIVE_SUPER_ADMIN: Prisma.AdministratorWhereInput = {
  ...LISTED,
  status: AdministratorStatus.ACTIVE,
  passwordHash: { not: null },
  roles: { some: { role: { key: SUPER_ADMIN_ROLE.key } } },
};

export function statusOf(record: {
  status: AdministratorStatus;
  passwordHash: string | null;
  roles: readonly unknown[];
}): AdministratorListStatus {
  if (record.status === AdministratorStatus.DISABLED) return 'suspended';
  if (!record.passwordHash) return 'invited';
  return record.roles.length > 0 ? 'active' : 'no_role';
}

/** Admin & Security › Admin users: the list and one administrator's page. Read only. */
@Injectable()
export class AdminAdministratorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    @Inject(jwtConfig.KEY) private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  async list(viewer: AuthenticatedAdministrator, query: AdministratorListQuery) {
    const base: Prisma.AdministratorWhereInput[] = [LISTED];
    if (query.q) base.push(searchWhere(query.q));
    if (query.roleId) base.push({ roles: { some: { roleId: query.roleId } } });
    const status = query.status ?? 'all';
    const where: Prisma.AdministratorWhereInput = {
      AND: status === 'all' ? base : [...base, STATUS_WHERE[status]],
    };
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.pageSize;
    const count = (extra?: Prisma.AdministratorWhereInput) =>
      this.prisma.administrator.count({ where: { AND: extra ? [...base, extra] : base } });
    const [records, total, all, active, invited, suspended, noRole] = await Promise.all([
      this.prisma.administrator.findMany({
        where,
        include: ROW_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.administrator.count({ where }),
      count(),
      count(STATUS_WHERE.active),
      count(STATUS_WHERE.invited),
      count(STATUS_WHERE.suspended),
      count(STATUS_WHERE.no_role),
    ]);
    return {
      items: records.map((record) => this.row(record, viewer)),
      total,
      page,
      pageSize,
      counts: { all, active, invited, suspended, noRole },
    } satisfies AdministratorPage;
  }

  async detail(viewer: AuthenticatedAdministrator, id: string): Promise<AdministratorDetailView> {
    const record = await this.find(id);
    const now = new Date();
    const [permissions, invitedBy, accessRequest, sessions, events, otherSupers] =
      await Promise.all([
        this.prisma.permission.findMany({
          where: {
            roles: { some: { role: { administrators: { some: { administratorId: id } } } } },
          },
          select: { key: true },
          orderBy: { key: 'asc' },
        }),
        record.invitedById
          ? this.prisma.administrator.findUnique({
              where: { id: record.invitedById },
              select: { id: true, firstName: true, lastName: true },
            })
          : null,
        this.prisma.adminAccessRequest.findFirst({
          where: { administratorId: id, status: AdminAccessRequestStatus.PENDING },
          select: { id: true },
        }),
        this.prisma.adminSession.findMany({
          where: {
            administratorId: id,
            revokedAt: null,
            lastUsedAt: { gt: new Date(now.getTime() - this.jwt.admin.sessionIdleTimeoutMs) },
          },
          orderBy: { lastUsedAt: 'desc' },
        }),
        this.prisma.auditLog.findMany({
          where: { administratorId: id },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: RULES.recentActivity,
        }),
        this.prisma.administrator.count({ where: { ...ACTIVE_SUPER_ADMIN, id: { not: id } } }),
      ]);
    const row = this.row(record, viewer);
    return {
      ...row,
      permissions: permissions.map((p) => p.key),
      invitedBy: invitedBy
        ? { id: invitedBy.id, fullName: fullName(invitedBy.firstName, invitedBy.lastName) }
        : null,
      suspendedAt: record.suspendedAt?.toISOString() ?? null,
      suspendedReason: record.suspendedReason,
      accessRequested: accessRequest !== null,
      sessions: sessions.map((session) => ({
        id: session.id,
        device: session.userAgent ? describeDevice(session.userAgent).label : null,
        ipAddress: session.ipAddress,
        location: session.location,
        createdAt: session.createdAt.toISOString(),
        lastUsedAt: session.lastUsedAt.toISOString(),
      })),
      recentActivity: events.map((event) => ({
        id: event.id,
        summary: summarise(event.action, asMetadata(event.metadata), event.location),
        outcome: event.outcome === AuditOutcome.SUCCESS ? 'success' : 'failure',
        createdAt: event.createdAt.toISOString(),
      })),
      can: actionsFor(viewer, row, otherSupers === 0),
    };
  }

  /** A listed (not removed) administrator with roles and their latest invitation link. */
  async find(id: string): Promise<AdministratorRecord> {
    const record = isUuid(id)
      ? await this.prisma.administrator.findFirst({
          where: { id, ...LISTED },
          include: ROW_INCLUDE,
        })
      : null;
    if (!record) throw administratorNotFound();
    return record;
  }

  row(record: AdministratorRecord, viewer: { id: string }): AdministratorRowView {
    const status = statusOf(record);
    const link = record.passwordResetTokens[0];
    const now = Date.now();
    return {
      id: record.id,
      fullName: fullName(record.firstName, record.lastName),
      initials: initialsOf(record.firstName, record.lastName),
      email: record.email,
      photoUrl: this.storage.publicUrlOrNull(record.photoKey),
      jobTitle: record.jobTitle,
      status,
      roles: record.roles
        .map(({ role }) => ({
          id: role.id,
          key: role.key,
          name: role.name,
          isSystem: role.isSystem,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      invite:
        status === 'invited'
          ? {
              expiresAt: (link?.expiresAt ?? record.createdAt).toISOString(),
              expired: !link || link.expiresAt.getTime() <= now,
            }
          : null,
      lastSignInAt: record.lastSignInAt?.toISOString() ?? null,
      lastActiveAt: record.lastActiveAt?.toISOString() ?? null,
      createdAt: record.createdAt.toISOString(),
      isYou: record.id === viewer.id,
    };
  }
}

function searchWhere(q: string): Prisma.AdministratorWhereInput {
  const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  const words = q.split(/\s+/).filter(Boolean);
  return {
    AND: words.map((word) => ({
      OR: [{ firstName: contains(word) }, { lastName: contains(word) }, { email: contains(word) }],
    })),
  };
}

/** What the viewer may do to this administrator, after the guard rails. */
export function actionsFor(
  viewer: Pick<AuthenticatedAdministrator, 'id' | 'roles' | 'permissions'>,
  target: Pick<AdministratorRowView, 'id' | 'status' | 'roles'>,
  isOnlyActiveSuperAdmin: boolean,
): AdministratorActionsView {
  const manage = viewer.permissions.includes('admins.manage');
  const targetIsSuper = isSuperAdmin(target.roles.map((role) => role.key));
  const allowed = manage && (!targetIsSuper || isSuperAdmin(viewer.roles));
  const actOn = allowed && target.id !== viewer.id;
  const lastSuper = targetIsSuper && target.status === 'active' && isOnlyActiveSuperAdmin;
  const invited = target.status === 'invited';
  return {
    changeRole: actOn && target.status !== 'suspended' && !lastSuper,
    suspend: actOn && (target.status === 'active' || target.status === 'no_role') && !lastSuper,
    reactivate: actOn && target.status === 'suspended',
    remove: actOn && !invited && !lastSuper,
    resendInvite: allowed && invited,
    revokeInvite: allowed && invited,
  };
}
