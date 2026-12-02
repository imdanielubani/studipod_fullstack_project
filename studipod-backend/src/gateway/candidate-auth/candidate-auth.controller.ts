import {
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiException } from '../../common/exceptions/api.exception';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import {
  CANDIDATE_REFRESH_COOKIE,
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
  type RefreshCookieOptions,
} from '../../common/utils/refresh-cookie';
import { appConfig } from '../../config/app.config';
import { jwtConfig } from '../../config/jwt.config';
import { CANDIDATE_AUTH_DOC_ERRORS as E } from './candidate-auth.docs';
import { CandidateSessionService, type CandidateSessionView } from './candidate-session.service';
import { CandidateSessionDoc } from './dto/candidate-auth.responses';

/**
 * Candidate authentication for the webapp. Requirements:
 * studipod-webapp/docs/api-integration/candidate-authentication-requirements.md
 *
 * Refresh uses the general rate limit, not the strict sign-in limit: every app
 * start calls it, many candidates can share one hospital network, and a
 * 256-bit refresh token cannot be guessed.
 */
@ApiTags('Candidate authentication')
@Controller({ path: 'auth', version: '1' })
export class CandidateAuthController {
  private readonly cookie: RefreshCookieOptions;

  constructor(
    private readonly sessions: CandidateSessionService,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY) jwt: ConfigType<typeof jwtConfig>,
  ) {
    this.cookie = {
      name: CANDIDATE_REFRESH_COOKIE,
      path: `/${app.apiPrefix}/v${app.apiVersion}/auth`,
      maxAgeMs: jwt.candidate.sessionIdleTimeoutMs,
      secure: app.environment !== 'development' && app.environment !== 'test',
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TrustedOriginGuard)
  @ApiCookieAuth('candidateRefreshCookie')
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Restore the session from the refresh cookie (app start)',
    description:
      'Called by the webapp splash screen on every start, and before the access token expires. Rotates the `studipod_refresh` cookie (HttpOnly, SameSite=Strict, path /api/v1/auth). A session ends after 30 days without a refresh, or when the browser closes if "Keep me logged in" was off. Presenting an already-rotated cookie ends the session (token theft). Send with `credentials: include`. No request body.',
  })
  @ApiDataResponse(
    HttpStatus.OK,
    CandidateSessionDoc,
    'Signed in. New access token and the candidate; the refresh cookie is rotated.',
  )
  @ApiErrorResponses(E.unauthenticated, E.forbiddenOrigin, E.rateLimited)
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView> {
    try {
      const issued = await this.sessions.refresh(readRefreshCookie(request, this.cookie));
      setRefreshCookie(reply, issued.refreshToken, this.cookie, {
        sessionOnly: !issued.persistent,
      });
      return issued.view;
    } catch (error: unknown) {
      // Only a refused session clears the cookie. A database or Valkey blip (5xx) keeps it,
      // so the webapp's retry can still restore the session.
      if (error instanceof ApiException && error.getStatus() === Number(HttpStatus.UNAUTHORIZED)) {
        clearRefreshCookie(reply, this.cookie);
      }
      throw error;
    }
  }
}
