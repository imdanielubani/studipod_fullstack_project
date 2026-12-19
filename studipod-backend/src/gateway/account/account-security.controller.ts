import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  CandidateFirebaseLogInDto,
  CandidateGoogleLogInDto,
} from '../candidate-auth/dto/candidate-auth.dto';
import { AccountSessionsService, type DeviceSessionView } from './account-sessions.service';
import { ACCOUNT_DOC_ERRORS as E } from './account.docs';
import { DeviceSessionDoc, SignedOutOthersDoc, SignInMethodsDoc } from './dto/account.responses';
import { SignInMethodsService, type SignInMethodsView } from './sign-in-methods.service';

/**
 * Settings › Password & security (where you're logged in) and Connected accounts (Google and
 * Apple). Every route needs the candidate access token.
 */
@ApiTags('Account settings')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account', version: '1' })
@UseGuards(CandidateAuthGuard)
export class AccountSecurityController {
  constructor(
    private readonly sessions: AccountSessionsService,
    private readonly methods: SignInMethodsService,
  ) {}

  @Get('sessions')
  @ApiOperation({
    summary: 'Where I’m logged in',
    description:
      'Every device that is still logged in: the browser and system read from its User-Agent, the approximate city, when it logged in and when it was last active (updated when it renews its session). This device first and marked. IP addresses are never returned.',
  })
  @ApiDataListResponse(HttpStatus.OK, DeviceSessionDoc, 'The devices.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  list(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<DeviceSessionView[]> {
    return this.sessions.list(candidate.id, candidate.sessionId);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Log out one device',
    description:
      'That device needs to log in again. This device is logged out with `POST /auth/log-out` instead (CURRENT_SESSION). Audited.',
  })
  @ApiNoContentResponse({ description: 'Logged out.' })
  @ApiErrorResponses(E.unauthenticated, E.currentSession, E.sessionNotFound, E.rateLimited)
  async end(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('sessionId') sessionId: string,
  ): Promise<void> {
    await this.sessions.end(candidate.id, candidate.sessionId, sessionId);
  }

  @Post('sessions/sign-out-others')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Log out everywhere else',
    description: 'Every other device needs to log in again; this one stays. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, SignedOutOthersDoc, 'How many devices were logged out.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  endOthers(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<{ ended: number }> {
    return this.sessions.endOthers(candidate.id, candidate.sessionId);
  }

  @Get('sign-in-methods')
  @ApiOperation({
    summary: 'My log-in methods',
    description:
      'Whether email and password works, and the Google and Apple accounts connected (the email each reported, when it was connected and last used).',
  })
  @ApiDataResponse(HttpStatus.OK, SignInMethodsDoc, 'The log-in methods.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  signInMethods(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<SignInMethodsView> {
    return this.methods.list(candidate.id);
  }

  @Post('sign-in-methods/google')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Connect Google',
    description:
      'The webapp opens the same Google pop-up as log in and sends its one-time code; the API verifies it with Google and connects that Google account, whatever its email. A Google account that already logs in to another StudiPod account is refused (IDENTITY_IN_USE); one Google account per StudiPod account, and not while Apple is connected (OTHER_PROVIDER_LINKED). Connecting the same one again changes nothing. The candidate is emailed. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, SignInMethodsDoc, 'Connected.')
  @ApiErrorResponses(
    E.validation,
    E.ssoFailed,
    E.unauthenticated,
    E.identityInUse,
    E.providerAlreadyLinked,
    E.otherProviderLinked,
    E.rateLimited,
    E.ssoUnavailable,
  )
  linkGoogle(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateGoogleLogInDto,
  ): Promise<SignInMethodsView> {
    return this.methods.linkGoogle(candidate.id, body.code);
  }

  @Post('sign-in-methods/apple')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Connect Apple',
    description:
      'The webapp runs the same Apple (Firebase) pop-up as log in and sends the Firebase ID token; the API verifies it and connects that Apple ID. Same rules as Google.',
  })
  @ApiDataResponse(HttpStatus.OK, SignInMethodsDoc, 'Connected.')
  @ApiErrorResponses(
    E.validation,
    E.ssoFailed,
    E.unauthenticated,
    E.identityInUse,
    E.providerAlreadyLinked,
    E.otherProviderLinked,
    E.rateLimited,
    E.ssoUnavailable,
  )
  linkApple(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateFirebaseLogInDto,
  ): Promise<SignInMethodsView> {
    return this.methods.linkApple(candidate.id, body.idToken);
  }

  @Delete('sign-in-methods/:identityId')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Disconnect Google or Apple',
    description:
      'Allowed while another way to log in remains: a password or another connected account (LAST_SIGN_IN_METHOD otherwise). StudiPod data is kept. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, SignInMethodsDoc, 'Disconnected.')
  @ApiErrorResponses(E.unauthenticated, E.identityNotFound, E.lastSignInMethod, E.rateLimited)
  unlink(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('identityId') identityId: string,
  ): Promise<SignInMethodsView> {
    return this.methods.unlink(candidate.id, identityId);
  }
}
