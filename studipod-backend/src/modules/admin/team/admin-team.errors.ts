import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import { TEAM_ERROR_CODES as CODES } from './admin-team.constants';

export const administratorNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this administrator.',
  });

export const roleNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this role.',
  });

export const notYourself = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.notYourself,
    message: 'You can’t change your own access. Ask another administrator.',
  });

export const lastSuperAdmin = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.lastSuperAdmin,
    message:
      'StudiPod needs at least one active Super Admin. Make someone else a Super Admin first.',
  });

export const superAdminOnly = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.superAdminOnly,
    message: 'Only a Super Admin can give or take away Super Admin access.',
  });

export const permissionNotHeld = (permissions: readonly string[]): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.permissionNotHeld,
    message: 'You can’t give permissions you don’t have yourself.',
    meta: { permissions: [...permissions] },
  });

export const ownRole = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.ownRole,
    message: 'You can’t change a role you hold. Ask another administrator.',
  });

export const systemRole = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.systemRole,
    message: 'Built-in roles can’t be changed or deleted.',
  });

export const roleInUse = (memberCount: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.roleInUse,
    message:
      memberCount === 1
        ? '1 administrator has this role. Choose a role to move them to.'
        : `${memberCount} administrators have this role. Choose a role to move them to.`,
    meta: { memberCount },
  });

export const emailTaken = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.emailTaken,
    message: 'This person is already an administrator.',
  });

export const roleNameTaken = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.roleNameTaken,
    message: 'A role with this name already exists.',
  });

export const invalidState = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });
