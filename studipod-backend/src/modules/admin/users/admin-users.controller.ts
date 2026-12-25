import {
  applyDecorators,
  Body,
  Controller,
  Delete,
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
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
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
import { AdminUserActionsService } from './admin-user-actions.service';
import type {
  UserActionChallengeView,
  UserActionResultView,
  UserPlanView,
} from './admin-user-actions.service';
import { AdminUserProfileService, type UserProfileView } from './admin-user-profile.service';
import { ADMIN_USERS_DOC_ERRORS as E } from './admin-users.docs';
import {
  AdminUsersService,
  type DeactivationRowView,
  type UserFiltersView,
  type UserListView,
} from './admin-users.service';
import {
  ChangePlanDto,
  ConfirmUserActionDto,
  DeclineDeactivationDto,
  ListUsersQueryDto,
  StartUserActionDto,
} from './dto/admin-users.dto';
import {
  AdminDeactivationRequestDoc,
  AdminUserActionResultDoc,
  AdminUserChallengeDoc,
  AdminUserCodeResentDoc,
  AdminUserFiltersDoc,
  AdminUserListDoc,
  AdminUserPlanDoc,
  AdminUserProfileDoc,
} from './dto/admin-users.responses';

type Admin = AuthenticatedAdministrator;
const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('users.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('users.view', 'users.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/**
 * Sidebar › Users › All users: candidate accounts, their profiles and the
 * Account deactivation queue. Contact details stay masked. Reading needs
 * users.view; changes need users.manage, a reason and an emailed code.
 */
@ApiTags('Admin users')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/users', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly profiles: AdminUserProfileService,
    private readonly actions: AdminUserActionsService,
  ) {}

  @Get()
  @view(
    'List candidates',
    'Newest first, 8 a page. The tab, search and filters combine. Also returns the tab counts and the header stats. Closed (deactivated) accounts aren’t listed.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserListDoc, 'One page of candidates.')
  list(@Query() query: ListUsersQueryDto): Promise<UserListView> {
    return this.users.list(query);
  }

  @Get('filters')
  @view(
    'Filter options',
    'Countries, exams, professions and education levels to filter by, and the Block reason categories.',
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserFiltersDoc, 'The options.')
  filters(): Promise<UserFiltersView> {
    return this.users.filters();
  }

  @Get('deactivation-requests')
  @view(
    'Account deactivation requests',
    'Waiting requests, the closest answer-by date first. Every request gets an answer within 30 days.',
  )
  @ApiDataListResponse(HttpStatus.OK, AdminDeactivationRequestDoc, 'Waiting requests.')
  deactivationRequests(): Promise<DeactivationRowView[]> {
    return this.users.deactivationRequests();
  }

  @Post('actions/:challengeId/resend')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Resend the confirmation code',
    'Sends a new code; the old one stops working. Tries aren’t refilled.',
    E.challengeExpired,
    E.resendTooSoon,
    E.locked,
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserCodeResentDoc, 'A new code was emailed.')
  resend(
    @Param('challengeId') challengeId: string,
    @CurrentAdministrator() admin: Admin,
  ): Promise<Omit<UserActionChallengeView, 'challengeId' | 'maskedEmail'>> {
    return this.actions.resend(admin, challengeId);
  }

  @Post('actions/:challengeId/confirm')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Confirm a change with the emailed code',
    'Makes the change: reactivate, block (signs them out everywhere), unblock, show contact details (email and mobile number) for 10 minutes, close the account (data erased after 30 days), or sign them out of every device (`sessionsEnded`; the account is otherwise unchanged). The candidate is emailed about status changes, and every change is audited with the reason. After 5 wrong codes your own account is locked for 15 minutes.',
    E.validation,
    E.codeIncorrect,
    E.codeExpired,
    E.challengeExpired,
    E.locked,
    E.notAllowed,
    E.noRequest,
    E.deactivationBlocked,
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserActionResultDoc, 'Done.')
  confirm(
    @Param('challengeId') challengeId: string,
    @Body() body: ConfirmUserActionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<UserActionResultView> {
    return this.actions.confirm(admin, challengeId, body.code, requestContext(req));
  }

  @Get(':id')
  @view(
    'A candidate’s profile',
    'About, masked contact details (email and mobile number, full while you may see them), account (sign-in methods, connected Google and Apple accounts with masked emails, devices signed in, an email change waiting for its link, Download your data requests), exams, recent activity and support tickets. Private messages and exported files are never included.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserProfileDoc, 'The profile.')
  profile(@Param('id') id: string, @CurrentAdministrator() admin: Admin): Promise<UserProfileView> {
    return this.profiles.profile(id, admin.id);
  }

  @Post(':id/actions')
  @StrictRateLimit()
  @change(
    'Start a change',
    'Checks the change is allowed and emails you a 6-digit code (10 minutes). Only your newest confirmation works. Approving a deactivation needs every support ticket closed first. `reset-two-step` turns off the candidate’s two-step verification (they lost their authenticator app): it needs it on, deletes the secret and recovery codes, and emails the candidate.',
    E.validation,
    E.notFound,
    E.notAllowed,
    E.noRequest,
    E.deactivationBlocked,
    E.twoStepNotOn,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminUserChallengeDoc, 'The code was emailed to you.')
  start(
    @Param('id') id: string,
    @Body() body: StartUserActionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<UserActionChallengeView> {
    return this.actions.start(admin, id, body, requestContext(req));
  }

  @Patch(':id/plan')
  @change(
    'Change the plan',
    'Kept for older consoles; use Billing › complimentary plans instead. Plus gives a complimentary Plus with no end date; Free ends their complimentary plans (a paid subscription isn’t touched, so `plan` may still be plus). No emailed code; the reason is audited. Setting the plan they already have changes nothing.',
    E.validation,
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminUserPlanDoc, 'The plan.')
  changePlan(
    @Param('id') id: string,
    @Body() body: ChangePlanDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<UserPlanView> {
    return this.actions.changePlan(admin, id, body, requestContext(req));
  }

  @Delete(':id/contact')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change(
    'Hide contact details',
    'Masks the details again before the 10 minutes are up.',
    E.notFound,
  )
  @ApiNoContentResponse({ description: 'Masked again.' })
  async hideContact(@Param('id') id: string, @CurrentAdministrator() admin: Admin): Promise<void> {
    await this.actions.hideContact(admin, id);
  }

  @Post(':id/deactivation-request/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change(
    'Decline a deactivation request',
    'They keep the account and are emailed your message. It also shows in their settings.',
    E.validation,
    E.notFound,
    E.noRequest,
  )
  @ApiNoContentResponse({ description: 'Declined.' })
  async decline(
    @Param('id') id: string,
    @Body() body: DeclineDeactivationDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.actions.declineDeactivation(admin, id, body.message, requestContext(req));
  }
}
