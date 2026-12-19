import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  ConfirmTwoStepSetupDto,
  RegenerateRecoveryCodesDto,
  TurnOffTwoStepDto,
} from './dto/two-step.dto';
import {
  RecoveryCodesDoc,
  TwoStepEnabledDoc,
  TwoStepSetupDoc,
  TwoStepStatusDoc,
} from './dto/two-step.responses';
import { TWO_STEP_DOC_ERRORS as E } from './two-step.docs';
import {
  TwoStepService,
  type RecoveryCodesView,
  type TwoStepEnabledView,
  type TwoStepSetupView,
  type TwoStepStatusView,
} from './two-step.service';

/**
 * Settings › Password & security › Two-step verification: an authenticator app (TOTP) with
 * single-use recovery codes. Every route needs the candidate access token; changes also need
 * a trusted origin and use the strict rate limit. Logging in with a code is
 * `POST /auth/two-step/verify`.
 */
@ApiTags('Account settings')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account/two-step', version: '1' })
@UseGuards(CandidateAuthGuard)
export class TwoStepController {
  constructor(private readonly twoStep: TwoStepService) {}

  @Get()
  @ApiOperation({
    summary: 'Two-step verification status',
    description: 'Whether it is on, since when, and how many recovery codes are unused.',
  })
  @ApiDataResponse(HttpStatus.OK, TwoStepStatusDoc, 'The status.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  status(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<TwoStepStatusView> {
    return this.twoStep.status(candidate.id);
  }

  @Post('setup')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Start setting up two-step verification',
    description:
      'Makes a new secret for the authenticator app: the `otpauthUri` (the webapp draws it as a QR code) and the same key in base32 for typing by hand. Nothing changes until `POST /account/two-step/setup/confirm` gets a code from it, within 15 minutes. Starting again replaces the key. While two-step is on this answers TWO_STEP_ALREADY_ON: turn it off first, so re-enrolling always starts fresh. The secret is stored encrypted and never returned once set up. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, TwoStepSetupDoc, 'The key for the authenticator app.')
  @ApiErrorResponses(E.unauthenticated, E.forbiddenOrigin, E.alreadyOn, E.rateLimited)
  startSetup(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<TwoStepSetupView> {
    return this.twoStep.startSetup(candidate.id);
  }

  @Post('setup/confirm')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Turn on two-step verification',
    description:
      'The first code from the authenticator app turns it on and returns ten single-use recovery codes. They are shown only now: StudiPod keeps only a hash of each. Wrong codes count toward the 15-minute pause. Emails the candidate. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, TwoStepEnabledDoc, 'Two-step is on; the recovery codes.')
  @ApiErrorResponses(
    E.validation,
    E.codeIncorrect,
    E.unauthenticated,
    E.forbiddenOrigin,
    E.alreadyOn,
    E.setupExpired,
    E.accountLocked,
    E.rateLimited,
  )
  confirmSetup(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: ConfirmTwoStepSetupDto,
  ): Promise<TwoStepEnabledView> {
    return this.twoStep.confirmSetup(candidate.id, body.code);
  }

  @Post('recovery-codes')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Make new recovery codes',
    description:
      'Needs a current code from the authenticator app, or the password (accounts that only log in with Google or Apple send a code). Returns ten new codes, shown only now; the old ones stop working. Emails the candidate. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, RecoveryCodesDoc, 'The new recovery codes.')
  @ApiErrorResponses(
    E.validation,
    E.codeIncorrect,
    E.confirmationRequired,
    E.unauthenticated,
    E.passwordIncorrect,
    E.forbiddenOrigin,
    E.notOn,
    E.accountLocked,
    E.rateLimited,
  )
  regenerate(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: RegenerateRecoveryCodesDto,
  ): Promise<RecoveryCodesView> {
    return this.twoStep.regenerateCodes(candidate.id, body);
  }

  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Turn off two-step verification',
    description:
      'Needs the password (when the account has one) and a code from the authenticator app or a recovery code. Deletes the secret and every recovery code. Emails the candidate. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, TwoStepStatusDoc, 'Two-step is off.')
  @ApiErrorResponses(
    E.validation,
    E.codeIncorrect,
    E.confirmationRequired,
    E.unauthenticated,
    E.passwordIncorrect,
    E.forbiddenOrigin,
    E.notOn,
    E.accountLocked,
    E.rateLimited,
  )
  turnOff(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: TurnOffTwoStepDto,
  ): Promise<TwoStepStatusView> {
    return this.twoStep.turnOff(candidate.id, body);
  }
}
