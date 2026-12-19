import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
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
import type { TeamChangeResult } from '../administrators/admin-administrator-actions.service';
import { ADMIN_TEAM_DOC_ERRORS as E } from './admin-team.docs';
import { AdminTeamConfirmService } from './admin-team-confirm.service';
import type { TeamChallengeView } from './admin-team-challenges.service';
import { ConfirmCodeDto } from './dto/admin-team.dto';
import { TeamChallengeDoc, TeamChangeResultDoc } from './dto/admin-team.responses';

type Admin = AuthenticatedAdministrator;
const CHALLENGE = ApiParam({
  name: 'challengeId',
  example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
});

/** The emailed-code step for Admin users and Roles & permissions. */
@ApiTags('Admin administrators')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/team/challenges', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
@RequirePermissions('admins.view', 'admins.manage')
export class AdminTeamChallengesController {
  constructor(private readonly confirmations: AdminTeamConfirmService) {}

  @Post(':challengeId/confirm')
  @CHALLENGE
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm a team change with the emailed code',
    description:
      'Checks the code (10 minutes, 5 tries), then runs every check again and makes the change: an invitation, a role change, a suspension, a reactivation, a removal, a role edit or a role deletion. After the last wrong code you are signed out everywhere and locked for 15 minutes.',
  })
  @ApiDataResponse(HttpStatus.OK, TeamChangeResultDoc, 'The change was made.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.codeIncorrect,
    E.codeExpired,
    E.challengeExpired,
    E.accountLocked,
    E.administratorNotFound,
    E.roleNotFound,
    E.notYourself,
    E.superAdminOnly,
    E.permissionNotHeld,
    E.lastSuperAdmin,
    E.ownRole,
    E.systemRole,
    E.roleInUse,
    E.emailTaken,
    E.roleNameTaken,
    E.invalidState,
  )
  confirm(
    @Param('challengeId') challengeId: string,
    @Body() body: ConfirmCodeDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<TeamChangeResult> {
    return this.confirmations.confirm(admin, challengeId, body.code, requestContext(req));
  }

  @Post(':challengeId/resend')
  @CHALLENGE
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Email a new code',
    description: 'After a minute, at most 3 times. The earlier code stops working.',
  })
  @ApiDataResponse(HttpStatus.OK, TeamChallengeDoc, 'A new code was sent.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.resendTooSoon,
    E.challengeExpired,
    E.accountLocked,
  )
  resend(
    @Param('challengeId') challengeId: string,
    @CurrentAdministrator() admin: Admin,
  ): Promise<TeamChallengeView> {
    return this.confirmations.resend(admin, challengeId);
  }
}
