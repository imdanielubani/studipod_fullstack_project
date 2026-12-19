import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../../common/swagger/api-docs';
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
import {
  AdministratorsQueryDto,
  ChangeRoleDto,
  InviteAdministratorDto,
  ReasonDto,
} from '../team/dto/admin-team.dto';
import {
  AdministratorDetailDoc,
  AdministratorPageDoc,
  TeamChallengeDoc,
} from '../team/dto/admin-team.responses';
import { AdminAdministratorActionsService } from './admin-administrator-actions.service';
import {
  AdminAdministratorsService,
  type AdministratorDetailView,
  type AdministratorPage,
} from './admin-administrators.service';

type Admin = AuthenticatedAdministrator;
const ID = ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });

/** A change that emails the administrator a code (confirm at /admin/team/challenges). */
const coded = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('admins.view', 'admins.manage'),
    HttpCode(HttpStatus.OK),
    ApiOperation({
      summary,
      description: `${description} Emails you a 6-digit code and returns the challenge; the change happens at \`POST /admin/team/challenges/{challengeId}/confirm\`, where every check runs again. Audited.`,
    }),
    ApiDataResponse(HttpStatus.OK, TeamChallengeDoc, 'Code sent.'),
    ApiErrorResponses(
      E.unauthenticated,
      E.forbidden,
      E.rateLimited,
      E.validation,
      E.accountLocked,
      ...errors,
    ),
  );

/**
 * Admin & Security › Admin users: administrator accounts, invitations, roles and status.
 * Reading needs admins.view; changes need admins.manage and an emailed code. Nobody changes
 * their own access, only a Super Admin gives or changes Super Admin, nobody gives
 * permissions they don't hold, and there is always at least one active Super Admin.
 */
@ApiTags('Admin administrators')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/administrators', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminAdministratorsController {
  constructor(
    private readonly administrators: AdminAdministratorsService,
    private readonly actions: AdminAdministratorActionsService,
  ) {}

  @Get()
  @RequirePermissions('admins.view')
  @ApiOperation({
    summary: 'Administrators',
    description:
      'Newest first, 20 a page (at most 50). Search by name or email, filter by status and role. Removed administrators are left out. `counts` feeds the status tabs.',
  })
  @ApiDataResponse(HttpStatus.OK, AdministratorPageDoc, 'A page of administrators.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation)
  list(@CurrentAdministrator() admin: Admin, @Query() query: AdministratorsQueryDto) {
    return this.administrators.list(admin, query);
  }

  @Post('invitations')
  @coded(
    'Invite an administrator',
    'First name, last name, a work email on the staff domain and a role. Once confirmed they get an email with a link to set their password (72 hours, single use); a removed administrator can be invited again.',
    E.roleNotFound,
    E.emailTaken,
    E.superAdminOnly,
    E.permissionNotHeld,
  )
  invite(
    @Body() body: InviteAdministratorDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.actions.startInvite(admin, body, requestContext(req));
  }

  @Get(':id')
  @ID
  @RequirePermissions('admins.view')
  @ApiOperation({
    summary: 'An administrator',
    description:
      'Their roles and permissions, status, invitation, suspension, browsers signed in now, latest activity and `can`: what you may do to them.',
  })
  @ApiDataResponse(HttpStatus.OK, AdministratorDetailDoc, 'The administrator.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.administratorNotFound)
  detail(@CurrentAdministrator() admin: Admin, @Param('id') id: string) {
    return this.administrators.detail(admin, id);
  }

  @Post(':id/role')
  @ID
  @coded(
    'Change an administrator’s role',
    'Replaces their roles with this one. It applies from their next request.',
    E.administratorNotFound,
    E.roleNotFound,
    E.notYourself,
    E.superAdminOnly,
    E.permissionNotHeld,
    E.lastSuperAdmin,
    E.invalidState,
  )
  changeRole(
    @Param('id') id: string,
    @Body() body: ChangeRoleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.actions.startChangeRole(admin, id, body, requestContext(req));
  }

  @Post(':id/suspend')
  @ID
  @coded(
    'Suspend an administrator',
    'They are signed out everywhere and can’t sign in until reactivated.',
    E.administratorNotFound,
    E.notYourself,
    E.superAdminOnly,
    E.lastSuperAdmin,
    E.invalidState,
  )
  suspend(
    @Param('id') id: string,
    @Body() body: ReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.actions.startStatusChange(admin, 'suspend', id, body.reason, requestContext(req));
  }

  @Post(':id/reactivate')
  @ID
  @coded(
    'Reactivate an administrator',
    'A suspended administrator can sign in again with their role.',
    E.administratorNotFound,
    E.notYourself,
    E.superAdminOnly,
    E.invalidState,
  )
  reactivate(
    @Param('id') id: string,
    @Body() body: ReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.actions.startStatusChange(
      admin,
      'reactivate',
      id,
      body.reason,
      requestContext(req),
    );
  }

  @Post(':id/remove')
  @ID
  @coded(
    'Remove an administrator',
    'Their roles are taken away, they are signed out everywhere and leave the list. Their history stays in the audit log.',
    E.administratorNotFound,
    E.notYourself,
    E.superAdminOnly,
    E.lastSuperAdmin,
    E.invalidState,
  )
  remove(
    @Param('id') id: string,
    @Body() body: ReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChallengeView> {
    return this.actions.startStatusChange(admin, 'remove', id, body.reason, requestContext(req));
  }

  @Post(':id/invitation/resend')
  @ID
  @RequirePermissions('admins.view', 'admins.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a new invitation',
    description:
      'Emails a new 72-hour link; the earlier link stops working. Only while they haven’t accepted. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, AdministratorDetailDoc, 'The administrator.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.administratorNotFound,
    E.superAdminOnly,
    E.invalidState,
  )
  resendInvite(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdministratorDetailView> {
    return this.actions.resendInvite(admin, id, requestContext(req));
  }

  @Post(':id/invitation/revoke')
  @ID
  @RequirePermissions('admins.view', 'admins.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Withdraw an invitation',
    description:
      'The link stops working and the invited account is deleted. Only while they haven’t accepted. Audited.',
  })
  @ApiNoContentResponse({ description: 'Withdrawn. No body.' })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.administratorNotFound,
    E.superAdminOnly,
    E.invalidState,
  )
  revokeInvite(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    return this.actions.revokeInvite(admin, id, requestContext(req));
  }
}

export type { AdministratorPage };
