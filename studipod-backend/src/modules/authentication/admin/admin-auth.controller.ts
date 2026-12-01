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
import type { FastifyReply, FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
import { TrustedOriginGuard } from '../../../common/guards/trusted-origin.guard';
import { requestContext } from '../../../common/utils/request-context';
import { appConfig } from '../../../config/app.config';
import { jwtConfig } from '../../../config/jwt.config';
import { AdminAccessRequestService } from './admin-access-request.service';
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
  clearRefreshCookie,
  readBearerToken,
  readRefreshCookie,
  setRefreshCookie,
  type RefreshCookieOptions,
} from './refresh-cookie';

/**
 * Administrator authentication for the admin dashboard.
 * Contract: studipod-admin-dashboard/docs/api/admin-authentication-contract.md
 */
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
      path: `/${app.apiPrefix}/v${app.apiVersion}/admin/auth`,
      maxAgeMs: jwt.admin.sessionIdleTimeoutMs,
      secure: app.environment !== 'development' && app.environment !== 'test',
    };
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  signIn(@Body() body: SignInDto, @Req() request: FastifyRequest): Promise<SignInChallengeView> {
    return this.signIns.signIn(body, requestContext(request));
  }

  @Post('sign-in/verify')
  @HttpCode(HttpStatus.OK)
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
  resendCode(@Body() body: ResendCodeDto, @Req() request: FastifyRequest): Promise<CodeResentView> {
    return this.signIns.resendCode(body, requestContext(request));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TrustedOriginGuard)
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AdminSessionView> {
    try {
      const issued = await this.sessions.refresh(
        readRefreshCookie(request),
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
  async signOut(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.sessions.signOut(
      readRefreshCookie(request),
      readBearerToken(request),
      requestContext(request),
    );
    clearRefreshCookie(reply, this.cookie);
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() body: ForgotPasswordDto, @Req() request: FastifyRequest): void {
    this.passwords.forgotPassword(body, requestContext(request));
  }

  @Post('password/reset/validate')
  @HttpCode(HttpStatus.OK)
  validateResetToken(@Body() body: ResetTokenDto): Promise<{ email: string }> {
    return this.passwords.validateResetToken(body);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() body: ResetPasswordDto, @Req() request: FastifyRequest): Promise<void> {
    return this.passwords.resetPassword(body, requestContext(request));
  }

  @Post('access-requests')
  @HttpCode(HttpStatus.ACCEPTED)
  requestAccess(@Body() body: AccessRequestDto, @Req() request: FastifyRequest): Promise<void> {
    return this.accessRequests.requestAccess(body.accessRequestToken, requestContext(request));
  }
}
