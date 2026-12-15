import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { readBearerToken } from '../../common/utils/refresh-cookie';
import { CandidateSessionService } from '../candidate-auth/candidate-session.service';
import { ACCOUNT_DOC_ERRORS as E } from './account.docs';
import { EmailChangeService, type EmailChangedView } from './email-change.service';
import { ConfirmEmailChangeDto } from './dto/account.dto';
import { EmailChangedDoc } from './dto/account.responses';

/**
 * The link emailed to a new address. It works without logging in (it may be opened on
 * another device); when the request carries this account's access token, that device stays
 * logged in and every other one is logged out.
 */
@ApiTags('Account settings')
@Controller({ path: 'account/email-change/confirm', version: '1' })
export class EmailChangeLinkController {
  constructor(
    private readonly emailChange: EmailChangeService,
    private readonly sessions: CandidateSessionService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Confirm a new email with the emailed link',
    description:
      'Uses the link once: the account’s email becomes the new address and stays verified, reset links sent to the old address stop working, and every other device is logged out (the one sending this stays logged in when it sends its access token). Audited. Optional `Authorization: Bearer`.',
  })
  @ApiDataResponse(HttpStatus.OK, EmailChangedDoc, 'The email was changed.')
  @ApiErrorResponses(
    E.validation,
    E.emailChangeLinkInvalid,
    E.emailAlreadyRegistered,
    E.rateLimited,
  )
  async confirm(
    @Body() body: ConfirmEmailChangeDto,
    @Req() request: FastifyRequest,
  ): Promise<EmailChangedView> {
    const accessToken = readBearerToken(request);
    const signedIn = accessToken ? await this.sessions.authenticate(accessToken) : null;
    return this.emailChange.confirm(
      body.token,
      signedIn ? { userId: signedIn.id, sessionId: signedIn.sessionId } : null,
    );
  }
}
