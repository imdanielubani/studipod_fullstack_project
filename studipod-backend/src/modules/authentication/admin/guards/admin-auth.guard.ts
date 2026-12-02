import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
  type CustomDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../../../common/exceptions/api.exception';
import type { PermissionKey } from '../../../admin/permissions/permission-catalogue';
import { AdminSessionService, type AuthenticatedAdministrator } from '../admin-session.service';
import { unauthenticated } from '../admin-auth.errors';
import { readBearerToken } from '../../../../common/utils/refresh-cookie';

type AdminRequest = FastifyRequest & { administrator?: AuthenticatedAdministrator };

const REQUIRED_PERMISSIONS = 'studipod:required-permissions';

/**
 * Requires every listed permission. Use with AdminAuthGuard and PermissionsGuard:
 * `@UseGuards(AdminAuthGuard, PermissionsGuard) @RequirePermissions('users.view')`.
 */
export const RequirePermissions = (...permissions: PermissionKey[]): CustomDecorator =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** The administrator authenticated by AdminAuthGuard. */
export const CurrentAdministrator = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedAdministrator => {
    const administrator = context.switchToHttp().getRequest<AdminRequest>().administrator;
    if (!administrator) throw unauthenticated();
    return administrator;
  },
);

/**
 * Admin routes: a valid admin-audience access token whose session is still
 * active and whose account still has console access (checked on every request,
 * so signing out or removing a role takes effect immediately).
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(private readonly sessions: AdminSessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    const token = readBearerToken(request);
    const administrator = token ? await this.sessions.authenticate(token) : null;
    if (!administrator) throw unauthenticated();
    request.administrator = administrator;
    return true;
  }
}

/** Checks @RequirePermissions against the permissions resolved from the database. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required =
      this.reflector.getAllAndOverride<readonly string[] | undefined>(REQUIRED_PERMISSIONS, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const administrator = context.switchToHttp().getRequest<AdminRequest>().administrator;
    if (!administrator) throw unauthenticated();
    if (required.every((permission) => administrator.permissions.includes(permission))) return true;
    throw new ApiException({
      status: HttpStatus.FORBIDDEN,
      code: COMMON_ERROR_CODES.forbidden,
      message: 'You do not have permission to do this.',
      meta: { required },
    });
  }
}
