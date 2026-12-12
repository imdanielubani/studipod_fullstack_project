import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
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
import { ADMIN_BOOKINGS_DOC_ERRORS as E } from './admin-bookings.docs';
import { ADMIN_BOOKINGS_RULES as RULES } from './admin-bookings.constants';
import {
  AdminBookingSessionsService,
  type AdminSessionPage,
} from './admin-booking-sessions.service';
import {
  AdminBookingsProblemsService,
  type DisputePage,
  type ReliabilityPage,
} from './admin-bookings-problems.service';
import {
  AdminBookingsSettingsService,
  type BookingSettingsView,
} from './admin-bookings-settings.service';
import {
  AdminBookingsSummaryService,
  type BookingsSummaryView,
} from './admin-bookings-summary.service';
import { AdminUserSessionsService, type UserSessionsView } from './admin-user-sessions.service';
import type { AdminDispute, AdminSessionDetail } from './admin-booking-views';
import {
  AdminNoteDto,
  BookingsSummaryQueryDto,
  DisputesQueryDto,
  ReliabilityQueryDto,
  ResolveDisputeDto,
  RestrictionDto,
  SaveBookingSettingsDto,
  SessionsQueryDto,
} from './dto/admin-bookings.dto';
import {
  AdminDisputeDoc,
  AdminSessionDetailDoc,
  AdminSessionPageDoc,
  BookingSettingsViewDoc,
  BookingsSummaryDoc,
  DisputePageDoc,
  ReliabilityPageDoc,
  UserSessionsDoc,
} from './dto/admin-bookings.responses';

const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const ID = (name: string) => ApiParam({ name, example: EXAMPLE_ID });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('bookings.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const manage = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('bookings.view', 'bookings.manage'),
    ApiOperation({ summary, description: `${description} Audited.` }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation, ...errors),
  );

/**
 * Sidebar › Bookings: Sessions, Problems and Booking settings, plus the Sessions tab of a
 * user’s profile. Reading needs bookings.view; every change needs bookings.manage and is
 * audited. Candidates’ cancellation messages are never returned.
 */
@ApiTags('Admin bookings')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminBookingsController {
  constructor(
    private readonly summaryService: AdminBookingsSummaryService,
    private readonly sessions: AdminBookingSessionsService,
    private readonly problems: AdminBookingsProblemsService,
    private readonly settings: AdminBookingsSettingsService,
    private readonly userSessions: AdminUserSessionsService,
  ) {}

  @Get('bookings/summary')
  @view(
    'Sessions summary',
    'Sessions today and in progress now, then completed, cancelled, no-shows and late cancellations in the period, with rates and a series by hour (one day) or by day. A custom period needs from and to (YYYY-MM-DD).',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, BookingsSummaryDoc, 'The summary.')
  summary(@Query() query: BookingsSummaryQueryDto): Promise<BookingsSummaryView> {
    return this.summaryService.summary(query.period ?? '7d', { from: query.from, to: query.to });
  }

  @Get('bookings/sessions')
  @view(
    'Sessions',
    'Filtered and paged. Upcoming, requests and in progress are soonest first; history and all sessions newest first. q matches a participant’s name or email.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AdminSessionPageDoc, 'One page of sessions.')
  list(@Query() query: SessionsQueryDto): Promise<AdminSessionPage> {
    return this.sessions.list(query);
  }

  @Get('bookings/sessions/:id')
  @ID('id')
  @view('One session', 'With its timeline, reschedules and any no-show dispute.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminSessionDetailDoc, 'The session.')
  detail(@Param('id') id: string): Promise<AdminSessionDetail> {
    return this.sessions.detail(id);
  }

  @Post('bookings/sessions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ID('id')
  @manage(
    'Cancel a session for everyone',
    'Proposed or confirmed sessions that haven’t finished. Reason “admin”; never late, so nobody gets a strike.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, AdminSessionDetailDoc, 'Cancelled.')
  cancel(
    @Param('id') id: string,
    @Body() body: AdminNoteDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<AdminSessionDetail> {
    return this.sessions.cancel(id, body.note, admin, requestContext(request));
  }

  @Post('bookings/sessions/:id/participants/:userId/reverse-no-show')
  @HttpCode(HttpStatus.OK)
  @ID('id')
  @ID('userId')
  @manage(
    'Reverse a no-show',
    'Removes the strike, settles an open dispute about it as reversed, and a session that ended as a no-show counts as held.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, AdminSessionDetailDoc, 'Reversed.')
  reverseNoShow(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() body: AdminNoteDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<AdminSessionDetail> {
    return this.sessions.reverseNoShow(id, userId, body.note, admin, requestContext(request));
  }

  @Post('bookings/sessions/:id/participants/:userId/clear-late-cancellation')
  @HttpCode(HttpStatus.OK)
  @ID('id')
  @ID('userId')
  @manage('Clear a late cancellation', 'Removes the strike.', E.notFound, E.invalidState)
  @ApiDataResponse(HttpStatus.OK, AdminSessionDetailDoc, 'Cleared.')
  clearLate(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() body: AdminNoteDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<AdminSessionDetail> {
    return this.sessions.clearLateCancellation(
      id,
      userId,
      body.note,
      admin,
      requestContext(request),
    );
  }

  @Get('bookings/problems/disputes')
  @view(
    'No-show disputes',
    'Open ones oldest first; resolved ones newest first. The candidate’s message is included: it is written to StudiPod.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, DisputePageDoc, 'One page of disputes.')
  disputes(@Query() query: DisputesQueryDto): Promise<DisputePage> {
    return this.problems.disputes(
      query.status ?? 'open',
      query.page ?? 1,
      query.pageSize ?? RULES.defaultPageSize,
    );
  }

  @Post('bookings/problems/disputes/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ID('id')
  @manage(
    'Resolve a dispute',
    'upheld keeps the no-show; reversed removes it and its strike.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, AdminDisputeDoc, 'Resolved.')
  resolve(
    @Param('id') id: string,
    @Body() body: ResolveDisputeDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<AdminDispute> {
    return this.problems.resolve(id, body.outcome, body.note, admin, requestContext(request));
  }

  @Get('bookings/problems/reliability')
  @view(
    'Reliability',
    'Candidates with at least the strikes set in Booking settings within its window (late cancellations not cleared and no-shows not reversed), and everyone restricted now. Most strikes first.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, ReliabilityPageDoc, 'One page.')
  reliability(@Query() query: ReliabilityQueryDto): Promise<ReliabilityPage> {
    return this.problems.reliability(query.page ?? 1, query.pageSize ?? RULES.defaultPageSize);
  }

  @Post('bookings/restrictions')
  @HttpCode(HttpStatus.NO_CONTENT)
  @manage(
    'Restrict booking',
    'The candidate can’t propose sessions for the days given (at most 90). Replaces an existing restriction.',
    E.notFound,
  )
  @ApiNoContentResponse({ description: 'Restricted.' })
  restrict(
    @Body() body: RestrictionDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.problems.restrict(
      body.userId,
      body.days,
      body.note,
      admin,
      requestContext(request),
    );
  }

  @Delete('bookings/restrictions/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID('userId')
  @RequirePermissions('bookings.view', 'bookings.manage')
  @ApiOperation({
    summary: 'Lift a restriction',
    description: 'Nothing happens if there is none. Audited.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound)
  @ApiNoContentResponse({ description: 'Lifted.' })
  lift(
    @Param('userId') userId: string,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.problems.lift(userId, admin, requestContext(request));
  }

  @Get('bookings/settings')
  @view('Booking settings', 'The rules in force, the defaults, and who changed them last.')
  @ApiDataResponse(HttpStatus.OK, BookingSettingsViewDoc, 'The rules.')
  getSettings(): Promise<BookingSettingsView> {
    return this.settings.get();
  }

  @Put('bookings/settings')
  @manage(
    'Change the booking rules',
    'Send every rule as `settings`. The webapp uses them within 30 seconds.',
  )
  @ApiDataResponse(HttpStatus.OK, BookingSettingsViewDoc, 'The saved rules.')
  saveSettings(
    @Body() body: SaveBookingSettingsDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<BookingSettingsView> {
    return this.settings.save(body.settings, admin, requestContext(request));
  }

  @Get('users/:id/sessions')
  @ID('id')
  @RequirePermissions('users.view', 'bookings.view')
  @ApiOperation({
    summary: 'A candidate’s sessions',
    description:
      'Their totals, strikes in the reliability window, any booking restriction and their latest 20 sessions. Read only.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound)
  @ApiDataResponse(HttpStatus.OK, UserSessionsDoc, 'Their sessions.')
  sessionsOf(@Param('id') id: string): Promise<UserSessionsView> {
    return this.userSessions.sessionsOf(id);
  }
}
