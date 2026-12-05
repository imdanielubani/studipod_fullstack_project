import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { ACCOUNT_DEACTIVATION_DOC_ERRORS as E } from './account-deactivation.docs';
import {
  AccountDeactivationService,
  type DeactivationRequestView,
} from './account-deactivation.service';
import { DeactivationRequestDoc, RequestDeactivationDto } from './dto/account-deactivation.dto';

/**
 * Settings › Delete account in the webapp. A candidate asks; an administrator approves
 * or declines in the admin dashboard (Users › All users › Account deactivation) within
 * 30 days. Every route needs the candidate access token.
 */
@ApiTags('Account deactivation')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account/deactivation-request', version: '1' })
@UseGuards(CandidateAuthGuard)
export class AccountDeactivationController {
  constructor(private readonly deactivation: AccountDeactivationService) {}

  @Get()
  @ApiOperation({
    summary: 'Get my deactivation request',
    description:
      'Whether the candidate asked to delete their account, and the answer so far. `status: "none"` when there is no request.',
  })
  @ApiDataResponse(HttpStatus.OK, DeactivationRequestDoc, 'The request, or status none.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  current(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<DeactivationRequestView> {
    return this.deactivation.current(candidate.id);
  }

  @Post()
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Ask StudiPod to delete my account',
    description:
      'Sends the request with a reason. The account keeps working until StudiPod answers (within 30 days). If approved, the account closes and is erased 30 days later unless the candidate logs in again. Accounts with a password must confirm it; wrong passwords count toward the 5-try pause. A declined request can be sent again. Emails a confirmation.',
  })
  @ApiDataResponse(HttpStatus.CREATED, DeactivationRequestDoc, 'Sent: status pending.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.passwordIncorrect,
    E.alreadyRequested,
    E.accountLocked,
    E.rateLimited,
  )
  request(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: RequestDeactivationDto,
  ): Promise<DeactivationRequestView> {
    return this.deactivation.request(candidate.id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancel my deactivation request',
    description: 'Withdraws a request that is still waiting. The account stays as it is.',
  })
  @ApiNoContentResponse({ description: 'Cancelled.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async cancel(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<void> {
    await this.deactivation.cancel(candidate.id);
  }
}
