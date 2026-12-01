import { Module } from '@nestjs/common';
import { AdministratorsService } from './administrators/administrators.service';
import { AuditLogService } from './audit-logs/audit-log.service';
import { PermissionCatalogueSync } from './permissions/permission-catalogue.sync';

/** Administrator accounts, roles, permissions and the audit log. */
@Module({
  providers: [AdministratorsService, AuditLogService, PermissionCatalogueSync],
  exports: [AdministratorsService, AuditLogService, PermissionCatalogueSync],
})
export class AdminModule {}
