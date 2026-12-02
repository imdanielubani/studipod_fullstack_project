import {
  Body,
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
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
import { TrustedOriginGuard } from '../../../common/guards/trusted-origin.guard';
import {
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import { appConfig } from '../../../config/app.config';
import { jwtConfig } from '../../../config/jwt.config';
import { AdminAccessRequestService } from './admin-access-request.service';
import { ADMIN_AUTH_DOC_ERRORS as E } from './admin-auth.docs';
import { AdminPasswordService } from './admin-password.service';
import type { AdminSessionView } from './admin-session.service';
import { AdminSessionService } from './admin-session.service';
import {
  AdminSignInService,
  type CodeResentView,
  type SignInChallengeView,
} from './admin-sign-in.service';
import {
  AccessRequestDto,
  ForgotPasswordDto,
  ResendCodeDto,
  ResetPasswordDto,
  ResetTokenDto,
  SignInDto,
  VerifyCodeDto,
} from './dto/admin-auth.dto';
import {
  AdminSessionDoc,
  CodeResentDoc,
  ResetTokenInfoDoc,
  SignInChallengeDoc,
} from './dto/admin-auth.responses';
import {
  ADMIN_REFRESH_COOKIE,
  clearRefreshCookie,
  readBearerToken,
  readRefreshCookie,
  setRefreshCookie,
  type RefreshCookieOptions,
} from '../../../common/utils/refresh-cookie';

/**
 * Administrator authentication for the admin dashboard.
 * Contract: studipod-admin-dashboard/docs/api/admin-authentication-contract.md
 */
@ApiTags('Admin authentication')
@Controller({ path: 'admin/auth', version: '1' })
@StrictRateLimit()
export class AdminAuthController {
  private readonly cookie: RefreshCookieOptions;

  constructor(
    private readonly signIns: AdminSignInService,
    private readonly sessions: AdminSessionService,
    private readonly passwords: AdminPasswordService,
    private readonly accessRequests: AdminAccessRequestService,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY) jwt: ConfigType<typeof jwtConfig>,
  ) {
    this.cookie = {
      name: ADMIN_REFRESH_COOKIE,
      path: `/${app.apiPrefix}/v${app.apiVersion}/admin/auth`,
      maxAgeMs: jwt.admin.sessionIdleTimeoutMs,
      secure: app.environment !== 'development' && app.environment !== 'test',
    };
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Step 1: check the password and email a sign-in code',
    description:
      'On success a 6-digit code is emailed to the work address (valid 10 minutes). Unknown emails get the same response as wrong passwords. 5 failures lock the email for 15 minutes.',
  })
  @ApiDataResponse(HttpStatus.OK, SignInChallengeDoc, 'Password correct; code sent.')
  @ApiErrorResponses(
    E.validation,
    E.invalidCredentials,
    E.accessDenied,
    E.accountLocked,
    E.rateLimited,
  )
  signIn(@Body() body: SignInDto, @Req() request: FastifyRequest): Promise<SignInChallengeView> {
    return this.signIns.signIn(body, requestContext(request));
  }

  @Post('sign-in/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Step 2: check the emailed code and start a session',
    description:
      'Returns the session and sets the `studipod_admin_refresh` cookie (HttpOnly, SameSite=Strict, path /api/v1/admin/auth). 5 attempts per code.',
  })
  @ApiDataResponse(HttpStatus.OK, AdminSessionDoc, 'Signed in. The refresh cookie is set.')
  @ApiErrorResponses(
    E.validation,
    E.codeIncorrect,
    E.codeExpired,
    E.challengeExpired,
    E.accountLocked,
    E.rateLimited,
  )
  async verifyCode(
    @Body() body: VerifyCodeDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AdminSessionView> {
    const issued = await this.signIns.verifyCode(body, requestContext(request));
    setRefreshCookie(reply, issued.refreshToken, this.cookie);
    return issued.view;
  }

  @Post('sign-in/resend-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Email a new sign-in code',
    description:
      'Allowed 45 seconds after the previous code, at most 5 times. The old code stops working. Remaining attempts are not refilled.',
  })
  @ApiDataResponse(HttpStatus.OK, CodeResentDoc, 'New code sent.')
  @ApiErrorResponses(
    E.validation,
    E.resendTooSoon,
    E.challengeExpired,
    E.accountLocked,
    E.rateLimited,
  )
  resendCode(@Body() body: ResendCodeDto, @Req() request: FastifyRequest): Promise<CodeResentView> {
    return this.signIns.resendCode(body, requestContext(request));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TrustedOriginGuard)
  @ApiCookieAuth('refreshCookie')
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Get a new access token from the refresh cookie',
    description:
      'Rotates the refresh cookie. Sessions end after 24 hours without a refresh. Presenting an already-rotated cookie ends the session (token theft). No request body.',
  })
  @ApiDataResponse(
    HttpStatus.OK,
    AdminSessionDoc,
    'New session data. The refresh cookie is rotated.',
  )
  @ApiErrorResponses(E.unauthenticated, E.forbiddenOrigin, E.rateLimited)
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AdminSessionView> {
    try {
      const issued = await this.sessions.refresh(
        readRefreshCookie(request, this.cookie),
        requestContext(request),
      );
      setRefreshCookie(reply, issued.refreshToken, this.cookie);
      return issued.view;
    } catch (error: unknown) {
      clearRefreshCookie(reply, this.cookie);
      throw error;
    }
  }

  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(TrustedOriginGuard)
  @ApiCookieAuth('refreshCookie')
  @ApiBearerAuth('accessToken')
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Sign out',
    description:
      'Ends the session named by the refresh cookie and/or the access token, and clears the cookie. Succeeds even when already signed out. No request body.',
  })
  @ApiNoContentResponse({ description: 'Signed out; the refresh cookie is cleared.' })
  @ApiErrorResponses(E.forbiddenOrigin, E.rateLimited)
  async signOut(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.sessions.signOut(
      readRefreshCookie(request, this.cookie),
      readBearerToken(request),
      requestContext(request),
    );
    clearRefreshCookie(reply, this.cookie);
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Email a password reset link',
    description:
      'Always answers 202, whether or not the account exists. Existing active accounts get a single-use link valid for 30 minutes (at most 5 per hour).',
  })
  @ApiAcceptedResponse({ description: 'Accepted. No body.' })
  @ApiErrorResponses(E.validation, E.rateLimited)
  forgotPassword(@Body() body: ForgotPasswordDto, @Req() request: FastifyRequest): void {
    this.passwords.forgotPassword(body, requestContext(request));
  }

  @Post('password/reset/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check a reset or setup link before showing the new-password form',
    description: 'Does not use up the link.',
  })
  @ApiDataResponse(HttpStatus.OK, ResetTokenInfoDoc, 'The link is valid.')
  @ApiErrorResponses(E.validation, E.resetLinkInvalid, E.rateLimited)
  validateResetToken(@Body() body: ResetTokenDto): Promise<{ email: string }> {
    return this.passwords.validateResetToken(body);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Set a new password from a reset or setup link',
    description: 'Uses up the link and signs the account out everywhere.',
  })
  @ApiNoContentResponse({ description: 'Password changed. No body.' })
  @ApiErrorResponses(E.validation, E.passwordPolicy, E.resetLinkInvalid, E.rateLimited)
  resetPassword(@Body() body: ResetPasswordDto, @Req() request: FastifyRequest): Promise<void> {
    return this.passwords.resetPassword(body, requestContext(request));
  }

  @Post('access-requests')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ask a Super Admin for console access',
    description:
      'For staff whose sign-in returned ADMIN_ACCESS_DENIED with an accessRequestToken. Creates one pending request (repeats are ignored) and emails the Super Admins.',
  })
  @ApiAcceptedResponse({ description: 'Request recorded. No body.' })
  @ApiErrorResponses(E.validation, E.accessRequestInvalid, E.rateLimited)
  requestAccess(@Body() body: AccessRequestDto, @Req() request: FastifyRequest): Promise<void> {
    return this.accessRequests.requestAccess(body.accessRequestToken, requestContext(request));
  }
}
