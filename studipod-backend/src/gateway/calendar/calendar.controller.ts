import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import { appConfig } from '../../config/app.config';
import {
  CalendarConnectionsService,
  type CalendarConnectionView,
} from '../../modules/calendar/calendar-connections.service';
import {
  CALENDAR_OAUTH_COOKIE,
  CALENDAR_PROVIDERS,
  CALENDAR_RULES,
  isCalendarProvider,
  type CalendarProviderName,
} from '../../modules/calendar/calendar.constants';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CALENDAR_DOC_ERRORS as E } from './calendar.docs';
import { ConnectCalendarDto, DisconnectCalendarQueryDto } from './dto/calendar.dto';
import { CalendarConnectionDoc, CalendarConnectStartDoc } from './dto/calendar.responses';

const PROVIDER_PARAM = {
  name: 'provider',
  enum: [...CALENDAR_PROVIDERS],
  description: '`google` (Google Calendar) or `microsoft` (Outlook).',
} as const;

function providerOf(value: string): CalendarProviderName {
  if (isCalendarProvider(value)) return value;
  throw new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'That calendar isn’t one StudiPod can connect.',
  });
}

/**
 * Settings › Connected accounts › Calendars: Google Calendar and Outlook. One-way: StudiPod
 * adds each confirmed session to the calendar, updates it when it moves and removes it when
 * it is cancelled; it never reads the calendar. Connecting is OAuth 2.0 (authorization code
 * with PKCE) through `POST …/connect` and the provider's redirect to `GET …/callback`.
 */
@ApiTags('Calendars')
@Controller({ path: 'calendar', version: '1' })
export class CalendarController {
  private readonly cookiePath: string;
  private readonly secureCookie: boolean;

  constructor(
    private readonly calendars: CalendarConnectionsService,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
  ) {
    this.cookiePath = `/${app.apiPrefix}/v${app.apiVersion}/calendar`;
    this.secureCookie = app.environment !== 'development' && app.environment !== 'test';
  }

  @Get('connections')
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'My calendars',
    description:
      'Google Calendar then Outlook: whether the server offers it (`available`), connected, broken (access removed or expired, reconnect) or not connected, the calendar account’s email and the last successful write. Tokens are never returned.',
  })
  @ApiDataListResponse(HttpStatus.OK, CalendarConnectionDoc, 'Both calendars.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  list(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<CalendarConnectionView[]> {
    return this.calendars.list(candidate.id);
  }

  @Post(':provider/connect')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CandidateAuthGuard, TrustedOriginGuard)
  @StrictRateLimit()
  @ApiBearerAuth('candidateAccessToken')
  @ApiTrustedOriginHeaders()
  @ApiParam(PROVIDER_PARAM)
  @ApiOperation({
    summary: 'Start connecting a calendar',
    description:
      'Returns the provider’s sign-in page for a full-page redirect, asking only to write events (Google: `calendar.events`; Microsoft: `Calendars.ReadWrite` and `offline_access`; both also `openid email` for the account’s email). Sets an HttpOnly cookie (`studipod_calendar_oauth`, 10 minutes, this path only) that ties the provider’s answer to this browser. A broken connection can be connected again; a working one answers CALENDAR_ALREADY_CONNECTED.',
  })
  @ApiDataResponse(HttpStatus.OK, CalendarConnectStartDoc, 'The page to open.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.forbiddenOrigin,
    E.notFound,
    E.alreadyConnected,
    E.rateLimited,
    E.unavailable,
  )
  async connect(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('provider') provider: string,
    @Body() body: ConnectCalendarDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ authorizeUrl: string; expiresAt: string }> {
    const started = await this.calendars.startConnect(
      candidate.id,
      providerOf(provider),
      body.returnTo ?? 'settings',
    );
    void reply.setCookie(CALENDAR_OAUTH_COOKIE, started.browserBinding, {
      httpOnly: true,
      secure: this.secureCookie,
      // Lax: the cookie must come back on the provider's top-level redirect to the callback.
      sameSite: 'lax',
      path: this.cookiePath,
      maxAge: Math.floor(CALENDAR_RULES.stateTtlMs / 1000),
    });
    return { authorizeUrl: started.authorizeUrl, expiresAt: started.expiresAt };
  }

  /**
   * The redirect URI registered with Google and Microsoft. Not called by the webapp, so it is
   * left out of the OpenAPI document; see src/modules/calendar/README.md.
   */
  @Get(':provider/callback')
  @ApiExcludeEndpoint()
  async callback(
    @Param('provider') provider: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const query = (request.query ?? {}) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
    const target = await this.calendars.completeConnect(
      providerOf(provider),
      { code: text(query.code), state: text(query.state), error: text(query.error) },
      request.cookies[CALENDAR_OAUTH_COOKIE],
    );
    void reply.clearCookie(CALENDAR_OAUTH_COOKIE, {
      httpOnly: true,
      secure: this.secureCookie,
      sameSite: 'lax',
      path: this.cookiePath,
    });
    void reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
    void reply.redirect(target, HttpStatus.FOUND);
  }

  @Delete(':provider')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CandidateAuthGuard, TrustedOriginGuard)
  @StrictRateLimit()
  @ApiBearerAuth('candidateAccessToken')
  @ApiTrustedOriginHeaders()
  @ApiParam(PROVIDER_PARAM)
  @ApiOperation({
    summary: 'Disconnect a calendar',
    description:
      'Stops adding sessions. With `removeEvents` (the default) the StudiPod sessions already added are removed from the calendar first (best effort). Google is asked to forget StudiPod’s access; Microsoft has no such call for one app, so the person can remove it in their Microsoft account. The tokens are deleted. Disconnecting a calendar that isn’t connected changes nothing. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, CalendarConnectionDoc, 'Now not connected.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.forbiddenOrigin, E.notFound, E.rateLimited)
  disconnect(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('provider') provider: string,
    @Query() query: DisconnectCalendarQueryDto,
  ): Promise<CalendarConnectionView> {
    return this.calendars.disconnect(
      candidate.id,
      providerOf(provider),
      query.removeEvents ?? true,
    );
  }
}
