import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  AccountDetailsService,
  type AccountView,
  type PendingEmailView,
} from './account-details.service';
import { AccountPasswordService, type PasswordChangedView } from './account-password.service';
import { ACCOUNT_DOC_ERRORS as E } from './account.docs';
import { EmailChangeService } from './email-change.service';
import { ChangePasswordDto, RequestEmailChangeDto, UpdateAccountDto } from './dto/account.dto';
import { AccountDoc, PasswordChangedDoc, PendingEmailDoc } from './dto/account.responses';

/**
 * Settings › Personal information and Password in the webapp: names, the mobile number,
 * changing the email (confirmed by an emailed link) and the password. Every route needs the
 * candidate access token. Opening the emailed link is `POST /account/email-change/confirm`.
 */
@ApiTags('Account settings')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account', version: '1' })
@UseGuards(CandidateAuthGuard)
export class AccountController {
  constructor(
    private readonly details: AccountDetailsService,
    private readonly emailChange: EmailChangeService,
    private readonly passwords: AccountPasswordService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My account details',
    description:
      'Names, email (with a change waiting for its link, if any), mobile number, whether the account has a password, and the session candidate.',
  })
  @ApiDataResponse(HttpStatus.OK, AccountDoc, 'The account.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  current(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<AccountView> {
    return this.details.current(candidate.id);
  }

  @Patch()
  @ApiOperation({
    summary: 'Change my names or mobile number',
    description:
      'Send only what changes. Names follow the sign-up rule (1 to 100 characters, trimmed); others see the full name. The mobile number is optional: with its country code, or without one when onboarding has a home country; stored in E.164; empty or null removes it. Returns the account with the updated `candidate` for the session. Audited without the values.',
  })
  @ApiDataResponse(HttpStatus.OK, AccountDoc, 'Saved.')
  @ApiErrorResponses(E.validation, E.mobileInvalid, E.unauthenticated, E.rateLimited)
  update(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: UpdateAccountDto,
  ): Promise<AccountView> {
    return this.details.update(candidate.id, body);
  }

  @Post('email-change')
  @HttpCode(HttpStatus.ACCEPTED)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Change my email (sends a link)',
    description:
      'Needs the current password (wrong ones count toward the 5-try pause). Emails a single-use link (24 hours) to the new address and a notice, with the new address partly hidden, to the current one. The email changes only when the link is opened; until then the current one keeps working. A new request replaces a waiting one. Accounts that only log in with Google or Apple set a password first (EMAIL_CHANGE_NEEDS_PASSWORD).',
  })
  @ApiDataResponse(HttpStatus.ACCEPTED, PendingEmailDoc, 'The link was sent.')
  @ApiErrorResponses(
    E.validation,
    E.emailUnchanged,
    E.unauthenticated,
    E.passwordIncorrect,
    E.emailChangeNeedsPassword,
    E.emailAlreadyRegistered,
    E.accountLocked,
    E.rateLimited,
  )
  requestEmailChange(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: RequestEmailChangeDto,
  ): Promise<PendingEmailView> {
    return this.emailChange.request(candidate.id, body);
  }

  @Post('email-change/resend')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Send the email change link again',
    description:
      'A new link (the previous one stops working), valid 24 hours. Once a minute, at most 5 times. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, PendingEmailDoc, 'A new link was sent.')
  @ApiErrorResponses(E.unauthenticated, E.noEmailChange, E.resendTooSoon, E.rateLimited)
  resendEmailChange(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<PendingEmailView> {
    return this.emailChange.resend(candidate.id);
  }

  @Delete('email-change')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancel my email change',
    description: 'The link stops working and the email stays as it is.',
  })
  @ApiNoContentResponse({ description: 'Cancelled.' })
  @ApiErrorResponses(E.unauthenticated, E.noEmailChange, E.rateLimited)
  async cancelEmailChange(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<void> {
    await this.emailChange.cancel(candidate.id);
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Change my password',
    description:
      'Needs the current password (wrong ones count toward the 5-try pause); the new one follows the sign-up rule and can’t be the current one. This device stays logged in; every other device is logged out, reset links stop working and a "password changed" email is sent. Accounts without a password set one with the emailed link from `POST /auth/password/forgot` instead (NO_PASSWORD).',
  })
  @ApiDataResponse(HttpStatus.OK, PasswordChangedDoc, 'Changed.')
  @ApiErrorResponses(
    E.validation,
    E.passwordReused,
    E.unauthenticated,
    E.passwordIncorrect,
    E.noPassword,
    E.accountLocked,
    E.rateLimited,
  )
  changePassword(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: ChangePasswordDto,
  ): Promise<PasswordChangedView> {
    return this.passwords.change(candidate.id, candidate.sessionId, body);
  }
}
