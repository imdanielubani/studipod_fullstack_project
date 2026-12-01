import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { AdministratorStatus, type Administrator } from '../../../database/prisma/generated/client';
import { SUPER_ADMIN_ROLE } from '../permissions/permission-catalogue';

/** An administrator with the roles and permissions resolved from them. */
export interface AdministratorWithAccess {
  readonly account: Administrator;
  /** Role keys, sorted. */
  readonly roles: readonly string[];
  /** Effective permission keys from every role, de-duplicated and sorted. */
  readonly permissions: readonly string[];
}

const ACCESS_INCLUDE = {
  roles: {
    include: {
      role: { include: { permissions: { include: { permission: { select: { key: true } } } } } },
    },
  },
} as const;

@Injectable()
export class AdministratorsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<AdministratorWithAccess | null> {
    const record = await this.prisma.administrator.findUnique({
      where: { email },
      include: ACCESS_INCLUDE,
    });
    return record ? toAccess(record) : null;
  }

  async findById(id: string): Promise<AdministratorWithAccess | null> {
    const record = await this.prisma.administrator.findUnique({
      where: { id },
      include: ACCESS_INCLUDE,
    });
    return record ? toAccess(record) : null;
  }

  /** Active Super Admins, who receive security notifications. */
  async findActiveSuperAdmins(): Promise<readonly Administrator[]> {
    return this.prisma.administrator.findMany({
      where: {
        status: AdministratorStatus.ACTIVE,
        roles: { some: { role: { key: SUPER_ADMIN_ROLE.key } } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}

type AdministratorRecord = Administrator & {
  roles: readonly {
    role: { key: string; permissions: readonly { permission: { key: string } }[] };
  }[];
};

function toAccess(record: AdministratorRecord): AdministratorWithAccess {
  const { roles, ...account } = record;
  const roleKeys = roles.map(({ role }) => role.key).sort();
  const permissions = [
    ...new Set(
      roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)),
    ),
  ].sort();
  return { account, roles: roleKeys, permissions };
}

/** True when the administrator may use the console at all. */
export function canUseConsole(administrator: AdministratorWithAccess): boolean {
  return (
    administrator.account.status === AdministratorStatus.ACTIVE && administrator.roles.length > 0
  );
}
