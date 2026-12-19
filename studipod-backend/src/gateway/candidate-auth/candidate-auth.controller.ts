import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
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
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiException } from '../../common/exceptions/api.exception';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataOneOfResponse,
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import {
  CANDIDATE_REFRESH_COOKIE,
  clearRefreshCookie,
  readBearerToken,
  readRefreshCookie,
  setRefreshCookie,
  type RefreshCookieOptions,
} from '../../common/utils/refresh-cookie';
import { requestContext } from '../../common/utils/request-context';
import { appConfig } from '../../config/app.config';
import { jwtConfig } from '../../config/jwt.config';
import { TWO_STEP_DOC_ERRORS as T } from '../two-step/two-step.docs';
import { VerifyTwoStepDto } from '../two-step/dto/two-step.dto';
import { TwoStepChallengeDoc } from '../two-step/dto/two-step.responses';
import {
  TwoStepSignInService,
  type SignInOutcome,
  type TwoStepChallengeView,
} from '../two-step/two-step-sign-in.service';
import { CandidateAccountsService } from './candidate-accounts.service';
import { CandidateSsoService } from './candidate-sso.service';
import { CANDIDATE_AUTH_DOC_ERRORS as E } from './candidate-auth.docs';
import { CandidateAuthGuard, CurrentCandidate } from './candidate-auth.guard';
import {
  CandidateEmailVerificationService,
  type VerificationChallengeView,
} from './candidate-email-verification.service';
import { CandidatePasswordService } from './candidate-password.service';
import {
  CandidateSessionService,
  type AuthenticatedCandidate,
  type CandidateSessionView,
  type CandidateView,
  type IssuedCandidateSession,
} from './candidate-session.service';
import {
  CandidateFirebaseLogInDto,
  CandidateGoogleLogInDto,
  CandidateForgotPasswordDto,
  CandidateLogInDto,
  CandidateLogOutDto,
  CandidateResetPasswordDto,
  CandidateResetTokenDto,
  CandidateSignUpDto,
  CandidateVerifyEmailDto,
} from './dto/candidate-auth.dto';
import {
  CandidateDoc,
  CandidateSessionDoc,
  CandidateResetTokenInfoDoc,
  CandidateVerificationChallengeDoc,
} from './dto/candidate-auth.responses';

/**
 * Candidate authentication for the webapp (PWA), under /api/v1/auth. The admin
 * dashboard uses /api/v1/admin/auth: separate routes, cookie, secrets and tables.
 * Requirements: studipod-webapp/docs/api-integration/candidate-authentication-requirements.md
 *
 * Refresh uses the general rate limit, not the strict sign-in limit: every app start
 * calls it, many candidates can share one hospital network, and a 256-bit refresh token
 * cannot be guessed. Routes that check a password or send email use the strict limit.
 */
@ApiTags('Candidate authentication')
@Controller({ path: 'auth', version: '1' })
export class CandidateAuthController {
  private readonly logger = new Logger(CandidateAuthController.name);
  private readonly cookie: RefreshCookieOptions;

  constructor(
    private readonly sessions: CandidateSessionService,
    private readonly accounts: CandidateAccountsService,
    private readonly verification: CandidateEmailVerificationService,
    private readonly passwords: CandidatePasswordService,
    private readonly sso: CandidateSsoService,
    private readonly twoStep: TwoStepSignInService,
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

  @Post('sign-up')
  @HttpCode(HttpStatus.CREATED)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Create an account (Sign up)',
    description:
      'Creates an unverified account, emails a 6-digit verification code (valid 24 hours) and logs the candidate in: returns the session and sets the `studipod_refresh` cookie (30 days). Unverified candidates can browse but not book or message. Send with `credentials: include`.',
  })
  @ApiDataResponse(HttpStatus.CREATED, CandidateSessionDoc, 'Account created and logged in.')
  @ApiErrorResponses(E.validation, E.forbiddenOrigin, E.emailAlreadyRegistered, E.rateLimited)
  async signUp(
    @Body() body: CandidateSignUpDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView> {
    return this.issue(reply, await this.accounts.signUp(body, requestContext(request)));
  }

  @Post('log-in')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Log in with email and password',
    description:
      'Returns the session and sets the `studipod_refresh` cookie: 30 days from the last use with `remember: true`, until the browser closes with `remember: false`. Unknown emails and wrong passwords get the same answer; 5 wrong passwords pause logging in for 15 minutes. With two-step verification on, no session starts: the answer is `{ twoStepRequired: true, challengeToken, expiresAt }` and `POST /auth/two-step/verify` finishes logging in.',
  })
  @ApiDataOneOfResponse(
    HttpStatus.OK,
    [CandidateSessionDoc, TwoStepChallengeDoc],
    'Logged in (the refresh cookie is set), or the two-step challenge.',
  )
  @ApiErrorResponses(
    E.validation,
    E.invalidCredentials,
    E.forbiddenOrigin,
    E.accountSuspended,
    E.accountBlocked,
    E.accountLocked,
    E.rateLimited,
  )
  async logIn(
    @Body() body: CandidateLogInDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView | TwoStepChallengeView> {
    return this.respond(reply, await this.accounts.logIn(body, requestContext(request)));
  }

  @Post('oauth/google')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Log in with Google',
    description:
      "The webapp opens Google's own sign-in pop-up (Google Identity Services, authorization code flow, `ux_mode: popup`) and sends the one-time code. The API exchanges it with Google using the server's client secret, verifies the returned ID token (Google's signature, issued for this client ID, not expired) and starts a normal StudiPod session: returns the session and sets the `studipod_refresh` cookie (30 days). A new email creates an account with the email already verified. An email that already has a password answers SSO_EMAIL_HAS_PASSWORD. No third party is involved and Google holds no StudiPod session. With two-step verification on, no session starts: the answer is `{ twoStepRequired: true, challengeToken, expiresAt }` and `POST /auth/two-step/verify` finishes logging in.",
  })
  @ApiDataOneOfResponse(
    HttpStatus.OK,
    [CandidateSessionDoc, TwoStepChallengeDoc],
    'Logged in (the refresh cookie is set), or the two-step challenge.',
  )
  @ApiErrorResponses(
    E.validation,
    E.ssoFailed,
    E.forbiddenOrigin,
    E.accountSuspended,
    E.accountBlocked,
    E.ssoEmailHasPassword,
    E.rateLimited,
    E.ssoUnavailable,
  )
  async logInWithGoogle(
    @Body() body: CandidateGoogleLogInDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView | TwoStepChallengeView> {
    return this.respond(reply, await this.sso.logInWithGoogle(body.code, requestContext(request)));
  }

  @Post('oauth/firebase')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Log in with Apple (Firebase)',
    description:
      'The webapp signs in with Firebase Authentication (Apple pop-up) and sends the Firebase ID token. The API verifies it with the Firebase Admin SDK (signature, this project, expiry, not revoked) and starts a normal StudiPod session: returns the session and sets the `studipod_refresh` cookie (30 days). Only Apple sign-ins are accepted here; Google uses `POST /auth/oauth/google` (a Firebase token from Google answers SSO_FAILED with reason UNSUPPORTED_PROVIDER). A new email creates an account with the email already verified. An email that already has a password answers SSO_EMAIL_HAS_PASSWORD. With two-step verification on, no session starts: the answer is `{ twoStepRequired: true, challengeToken, expiresAt }` and `POST /auth/two-step/verify` finishes logging in.',
  })
  @ApiDataOneOfResponse(
    HttpStatus.OK,
    [CandidateSessionDoc, TwoStepChallengeDoc],
    'Logged in (the refresh cookie is set), or the two-step challenge.',
  )
  @ApiErrorResponses(
    E.validation,
    E.ssoFailed,
    E.forbiddenOrigin,
    E.accountSuspended,
    E.accountBlocked,
    E.ssoEmailHasPassword,
    E.rateLimited,
    E.ssoUnavailable,
  )
  async logInWithFirebase(
    @Body() body: CandidateFirebaseLogInDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView | TwoStepChallengeView> {
    return this.respond(
      reply,
      await this.sso.logInWithFirebase(body.idToken, requestContext(request)),
    );
  }

  @Post('two-step/verify')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Finish logging in with a two-step code',
    description:
      'After log in (password, Google or Apple) answered `twoStepRequired`: send the `challengeToken` with the 6-digit code from the authenticator app, or with one recovery code instead. Starts the session exactly as log in does: returns it and sets the `studipod_refresh` cookie (30 days, or until the browser closes when "Keep me logged in" was off). The challenge works once and for 5 minutes; 5 wrong codes end it. Wrong codes also count toward the account\'s 15-minute pause. Each authenticator code works once. Using a recovery code emails the candidate.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateSessionDoc, 'Logged in. The refresh cookie is set.')
  @ApiErrorResponses(
    T.validation,
    T.codeIncorrect,
    T.confirmationRequired,
    T.challengeInvalid,
    T.forbiddenOrigin,
    T.accountSuspended,
    T.accountBlocked,
    T.accountLocked,
    T.rateLimited,
  )
  async verifyTwoStep(
    @Body() body: VerifyTwoStepDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CandidateSessionView> {
    return this.issue(
      reply,
      await this.twoStep.verify(
        body.challengeToken,
        { code: body.code, recoveryCode: body.recoveryCode },
        requestContext(request),
      ),
    );
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TrustedOriginGuard)
  @ApiCookieAuth('candidateRefreshCookie')
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Restore the session from the refresh cookie (app start)',
    description:
      'Called by the webapp on every start or reload to restore the session (the splash screen shows only on the first open in a tab; reloads restore quietly), and before the access token expires. Rotates the `studipod_refresh` cookie (HttpOnly, SameSite=Strict, path /api/v1/auth). A session ends after 30 days without a refresh, or when the browser closes if "Keep me logged in" was off. Presenting an already-rotated cookie ends the session (token theft). A server error keeps the cookie so the webapp can retry. Send with `credentials: include`. No request body.',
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
      return this.issue(
        reply,
        await this.sessions.refresh(readRefreshCookie(request, this.cookie)),
      );
    } catch (error: unknown) {
      // Only a refused session clears the cookie. A database or Valkey blip (5xx) keeps it,
      // so the webapp's retry can still restore the session.
      if (error instanceof ApiException && error.getStatus() === Number(HttpStatus.UNAUTHORIZED)) {
        clearRefreshCookie(reply, this.cookie);
      }
      throw error;
    }
  }

  @Post('log-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(TrustedOriginGuard)
  @ApiCookieAuth('candidateRefreshCookie')
  @ApiBearerAuth('candidateAccessToken')
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Log out',
    description:
      'Ends the session named by the refresh cookie and/or the access token and clears the cookie. With `allDevices: true`, ends every session of the account. Succeeds even when already logged out.',
  })
  @ApiNoContentResponse({ description: 'Logged out; the refresh cookie is cleared.' })
  @ApiErrorResponses(E.validation, E.forbiddenOrigin, E.rateLimited)
  async logOut(
    @Body() body: CandidateLogOutDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.sessions.logOut(readRefreshCookie(request, this.cookie), readBearerToken(request), {
      allDevices: body.allDevices ?? false,
    });
    clearRefreshCookie(reply, this.cookie);
  }

  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'Confirm the email with the 6-digit code',
    description:
      'Returns the candidate with `emailVerified: true`. Already verified: returns the candidate unchanged. 5 wrong codes: no code is accepted for 10 minutes (a resend does not lift this).',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateDoc, 'Email verified.')
  @ApiErrorResponses(E.validation, E.codeIncorrect, E.unauthenticated, E.codeAttemptsExceeded)
  verifyEmail(
    @Body() body: CandidateVerifyEmailDto,
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<CandidateView> {
    return this.verification.verify(candidate.id, body.code);
  }

  @Post('email/resend')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'Send a new verification code',
    description:
      'Emails a new code (the old one stops working). Allowed once every 60 seconds. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateVerificationChallengeDoc, 'A new code was sent.')
  @ApiErrorResponses(E.unauthenticated, E.emailAlreadyVerified, E.resendTooSoon)
  resendVerification(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<VerificationChallengeView> {
    return this.verification.resend(candidate.id);
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Email a password reset link',
    description:
      'Always answers 202, whether or not the email has an account, so it reveals nothing. An active account gets a single-use link to `<WEBAPP_URL>/reset-password?token=…`, valid 10 minutes; at most 3 per hour.',
  })
  @ApiAcceptedResponse({ description: 'Accepted. A link is sent if the account exists.' })
  @ApiErrorResponses(E.validation, E.rateLimited)
  requestPasswordReset(@Body() body: CandidateForgotPasswordDto): void {
    // Not awaited: the answer takes the same time whether or not the account exists.
    this.passwords.requestReset(body.email).catch((error: unknown) => {
      this.logger.error(`Password reset request failed: ${String(error)}`);
    });
  }

  @Post('password/reset/validate')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Check a reset link before showing the form',
    description: 'Returns the account email for a valid, unused link.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResetTokenInfoDoc, 'The link is valid.')
  @ApiErrorResponses(E.validation, E.resetLinkInvalid, E.rateLimited)
  validateResetToken(@Body() body: CandidateResetTokenDto): Promise<{ email: string }> {
    return this.passwords.validate(body.token);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Set a new password with a reset link',
    description:
      'Uses the link once. With `logOutOtherDevices: true` (the webapp default) every session ends. Lifts the log-in pause and emails a "password changed" notice.',
  })
  @ApiNoContentResponse({ description: 'Password changed.' })
  @ApiErrorResponses(E.validation, E.resetLinkInvalid, E.rateLimited)
  resetPassword(@Body() body: CandidateResetPasswordDto): Promise<void> {
    return this.passwords.reset(body.token, body.password, body.logOutOtherDevices);
  }

  /** A session sets the cookie; a two-step challenge sets nothing. */
  private respond(
    reply: FastifyReply,
    outcome: SignInOutcome,
  ): CandidateSessionView | TwoStepChallengeView {
    return outcome.kind === 'session' ? this.issue(reply, outcome.issued) : outcome.challenge;
  }

  /** Sets the refresh cookie for a new or refreshed session and returns its view. */
  private issue(reply: FastifyReply, issued: IssuedCandidateSession): CandidateSessionView {
    setRefreshCookie(reply, issued.refreshToken, this.cookie, { sessionOnly: !issued.persistent });
    return issued.view;
  }
}
