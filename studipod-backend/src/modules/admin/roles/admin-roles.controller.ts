import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ApiDataResponse, ApiErrorResponses } from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import { ADMIN_TEAM_DOC_ERRORS as E } from '../team/admin-team.docs';
import type { TeamChallengeView } from '../team/admin-team-challenges.service';
import { DeleteRoleDto, RoleDto, RolesQueryDto, UpdateRoleDto } from '../team/dto/admin-team.dto';
import {
  PermissionCatalogueDoc,
  RoleDetailDoc,
  RolePageDoc,
  TeamChallengeDoc,
} from '../team/dto/admin-team.responses';
import { AdminRolesService, type RoleDetailView, type RolePage } from './admin-roles.service';

type Admin = AuthenticatedAdministrator;
const ID = ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });

/**
 * Admin & Security › Roles & permissions. Reading needs admins.view; creating, editing and
 * deleting roles need admins.manage. Built-in roles are read-only, nobody edits a role they
 * hold, and nobody adds permissions they don't have. Members: GET /admin/administrators?roleId=.
 */
@ApiTags('Admin roles')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/roles', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminRolesController {
  constructor(private readonly roles: AdminRolesService) {}

  @Get()
  @RequirePermissions('admins.view')
  @ApiOperation({
    summary: 'Roles',
    description:
      'Built-in roles first, then A to Z, 20 a page, with how many administrators and permissions each has.',
  })
  @ApiDataResponse(HttpStatus.OK, RolePageDoc, 'A page of roles.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation)
  list(@CurrentAdministrator() admin: Admin, @Query() query: RolesQueryDto): Promise<RolePage> {
    return this.roles.list(admin, query);
  }

  @Get('catalogue')
  @RequirePermissions('admins.view')
  @ApiOperation({
    summary: 'Permission catalogue',
    description: 'Every permission, grouped by sidebar module, with sensitive ones marked.',
  })
  @ApiDataResponse(HttpStatus.OK, PermissionCatalogueDoc, 'The catalogue.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited)
  catalogue() {
    return this.roles.catalogue();
  }

  @Post()
  @RequirePermissions('admins.view', 'admins.manage')
  @ApiOperation({
    summary: 'Create a role',
    description:
      'A name (unique), an optional description and at least one permission you hold yourself. No code is needed: nobody has the role yet. Audited.',
  })
  @ApiDataResponse(HttpStatus.CREATED, RoleDetailDoc, 'The new role.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.roleNameTaken,
    E.permissionNotHeld,
  )
  create(
    @Body() body: RoleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<RoleDetailView> {
    return this.roles.create(admin, body, requestContext(req));
  }

  @Get(':id')
  @ID
  @RequirePermissions('admins.view')
  @ApiOperation({
    summary: 'A role',
    description: 'Its permission keys and `can`: whether you may edit or delete it.',
  })
  @ApiDataResponse(HttpStatus.OK, RoleDetailDoc, 'The role.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.roleNotFound)
  detail(@CurrentAdministrator() admin: Admin, @Param('id') id: string): Promise<RoleDetailView> {
    return this.roles.detail(admin, id);
  }

  @Patch(':id')
  @ID
  @RequirePermissions('admins.view', 'admins.manage')
  @ApiOperation({
    summary: 'Edit a role',
    description:
      'The full name, description and permission list, with a reason. Emails you a 6-digit code and returns the challenge; the change happens when it is confirmed (`POST /admin/team/challenges/{challengeId}/confirm`) and applies to its members from their next request. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, TeamChallengeDoc, 'Code sent.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.accountLocked,
    E.roleNotFound,
    E.systemRole,
    E.ownRole,
    E.permissionNotHeld,
    E.roleNameTaken,
  )
  update(
    @Param('id') id: string,
    @Body() body: UpdateRoleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.roles.startUpdate(admin, id, body, requestContext(req));
  }

  @Post(':id/delete')
  @ID
  @RequirePermissions('admins.view', 'admins.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete a role',
    description:
      'With a reason. When administrators have it, `reassignToRoleId` names the role they move to (one you could give them). Emails you a 6-digit code and returns the challenge; confirm it to delete. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, TeamChallengeDoc, 'Code sent.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.accountLocked,
    E.roleNotFound,
    E.systemRole,
    E.ownRole,
    E.roleInUse,
    E.superAdminOnly,
    E.permissionNotHeld,
  )
  remove(
    @Param('id') id: string,
    @Body() body: DeleteRoleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.roles.startDelete(admin, id, body, requestContext(req));
  }
}
