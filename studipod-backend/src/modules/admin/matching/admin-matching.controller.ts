import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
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
import { ADMIN_MATCHING_DOC_ERRORS as E } from './admin-matching.docs';
import {
  AdminMatchingActivityService,
  type MatchingActivityView,
} from './admin-matching-activity.service';
import {
  AdminMatchingRequestsService,
  type RequestLogPage,
} from './admin-matching-requests.service';
import {
  AdminMatchingSettingsService,
  type MatchCheckView,
  type MatchingSettingsView,
} from './admin-matching-settings.service';
import { AdminUserMatchingService, type UserMatchingView } from './admin-user-matching.service';
import {
  ActivityQueryDto,
  MatchCheckDto,
  MatchingSettingsBodyDto,
  RequestsExportQueryDto,
  RequestsQueryDto,
} from './dto/admin-matching.dto';
import {
  MatchCheckDoc,
  MatchingActivityDoc,
  MatchingSettingsViewDoc,
  RequestLogPageDoc,
  UserMatchingDoc,
} from './dto/admin-matching.responses';

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('matching.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/**
 * Sidebar › Matching: Configuration (rules and the Match checker) and Activity, plus the
 * Matching tab of a user’s profile. Reading needs matching.view; changing the rules needs
 * matching.manage. Request notes stay private between the candidates.
 */
@ApiTags('Admin matching')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminMatchingController {
  constructor(
    private readonly settings: AdminMatchingSettingsService,
    private readonly activityService: AdminMatchingActivityService,
    private readonly requestLog: AdminMatchingRequestsService,
    private readonly userMatching: AdminUserMatchingService,
  ) {}

  @Get('matching/settings')
  @view(
    'Matching rules',
    'The rules in force, the defaults, and who changed them last. Weights are for exam, availability, subjects, weakAreas and timezone only: partners are found by exam, and profession is not a factor. Rules saved with the old `profession` weight are returned without it, the other weights scaled back up to 100 (rules still at the old defaults come back as the new defaults); the next save stores them that way.',
  )
  @ApiDataResponse(HttpStatus.OK, MatchingSettingsViewDoc, 'The rules.')
  getSettings(): Promise<MatchingSettingsView> {
    return this.settings.get();
  }

  @Put('matching/settings')
  @RequirePermissions('matching.view', 'matching.manage')
  @ApiOperation({
    summary: 'Change the matching rules',
    description:
      'Send every rule. Weights add up to 100; Excellent > Very good > Good; the minimum score is below Good. Find partners uses them within 30 seconds. Audited. `discoverDefaults` was removed (Discover opens with no filters); older dashboards that still send it are accepted and it is ignored. `weights.profession` was removed too (partners are found by exam only) and is refused with VALIDATION_FAILED (`weights.profession`, `whitelistValidation`), because ignoring it would leave the other weights short of 100.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation)
  @ApiDataResponse(HttpStatus.OK, MatchingSettingsViewDoc, 'The saved rules.')
  saveSettings(
    @Body() body: MatchingSettingsBodyDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<MatchingSettingsView> {
    return this.settings.save(body, admin, requestContext(request));
  }

  @Post('matching/check')
  @HttpCode(HttpStatus.OK)
  @view(
    'Match checker',
    'The score between two candidates, factor by factor (exam, availability, subjects, weakAreas, timezone; profession is not a factor), every exam they share (`sharedExams`, marking whose primary exam each is, and `sharedCount`) and every reason one wouldn’t see the other in Discover. The score never hides anyone there: the minimum score only orders recommendations. Send `settings` to preview unsaved rules (a `profession` weight is refused, as for saving). Emails are masked.',
    E.validation,
    E.userNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, MatchCheckDoc, 'The check.')
  check(@Body() body: MatchCheckDto): Promise<MatchCheckView> {
    return this.settings.check(body.firstUserId, body.secondUserId, body.settings);
  }

  @Get('matching/activity')
  @view(
    'Matching activity',
    'Requests sent in the period and what became of them, the funnel from Discover to an accepted request, a series by hour (one day) or by day, acceptance by score band and supply per exam. A custom period needs from and to (YYYY-MM-DD).',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, MatchingActivityDoc, 'The activity.')
  activity(@Query() query: ActivityQueryDto): Promise<MatchingActivityView> {
    return this.activityService.activity(query.period ?? '30d', { from: query.from, to: query.to });
  }

  @Get('matching/requests')
  @view(
    'Connection requests',
    'Newest first. The note’s text is never returned; `hasNote` says whether there was one.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, RequestLogPageDoc, 'One page of requests.')
  requests(@Query() query: RequestsQueryDto): Promise<RequestLogPage> {
    return this.requestLog.list(query);
  }

  @Get('matching/requests/export')
  @view(
    'Export connection requests',
    'The same filters as the list, as CSV (at most 5,000 rows).',
    E.validation,
  )
  @ApiProduces('text/csv')
  @ApiResponse({ status: HttpStatus.OK, description: 'A CSV file.', schema: { type: 'string' } })
  async exportRequests(
    @Query() query: RequestsExportQueryDto,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const csv = await this.requestLog.exportCsv(query);
    await reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="connection-requests.csv"')
      .header('Cache-Control', 'no-store')
      .send(csv);
  }

  @Get('users/:id/matching')
  @RequirePermissions('users.view', 'matching.view')
  @ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ApiOperation({
    summary: 'A candidate’s matching',
    description:
      'Their visibility choices, exams, this week’s requests, partners, latest requests and how many blocks and reports involve them. Read only.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.userNotFound)
  @ApiDataResponse(HttpStatus.OK, UserMatchingDoc, 'Their matching.')
  userMatchingOf(@Param('id') id: string): Promise<UserMatchingView> {
    return this.userMatching.matching(id);
  }
}
