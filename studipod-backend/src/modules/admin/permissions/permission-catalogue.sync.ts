import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { PERMISSION_CATALOGUE, SUPER_ADMIN_ROLE } from './permission-catalogue';

/**
 * Keeps the permissions table and the Super Admin role in step with the code
 * on every start. Idempotent and safe when several replicas start together.
 * Other roles are managed by Super Admins and are never changed here.
 */
@Injectable()
export class PermissionCatalogueSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(PermissionCatalogueSync.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sync();
  }

  async sync(): Promise<void> {
    for (const permission of PERMISSION_CATALOGUE) {
      await this.prisma.permission.upsert({
        where: { key: permission.key },
        create: { key: permission.key, description: permission.description },
        update: { description: permission.description },
      });
    }

    const role = await this.prisma.role.upsert({
      where: { key: SUPER_ADMIN_ROLE.key },
      create: { ...SUPER_ADMIN_ROLE, isSystem: true },
      update: { isSystem: true },
    });
    const permissions = await this.prisma.permission.findMany({ select: { id: true } });
    const { count } = await this.prisma.rolePermission.createMany({
      data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
      skipDuplicates: true,
    });
    if (count > 0) {
      this.logger.log(`Granted ${count} new permission(s) to ${SUPER_ADMIN_ROLE.key}`);
    }
  }
}
