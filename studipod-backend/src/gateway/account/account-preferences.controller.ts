import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  AccountPreferencesService,
  type AccountPreferencesView,
} from './account-preferences.service';
import { ACCOUNT_DOC_ERRORS as E } from './account.docs';
import { SaveConsentDto, UpdateAccountPreferencesDto } from './dto/account-preferences.dto';
import { AccountPreferencesDoc } from './dto/account-preferences.responses';

/**
 * Settings › Language & region, saved to the account: app language, 12- or 24-hour times,
 * the date format and the first day of the week; and the cookie choices with their history. Every device the candidate logs in on
 * shows dates and times the same way. Every route needs the candidate access token.
 */
@ApiTags('Account settings')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account/preferences', version: '1' })
@UseGuards(CandidateAuthGuard)
export class AccountPreferencesController {
  constructor(private readonly preferences: AccountPreferencesService) {}

  @Get()
  @ApiOperation({
    summary: 'My language & region choices',
    description:
      'The saved choices, or the defaults until one is saved (`en-GB`, `12h`, `weekday`, `monday`; `updatedAt` null).',
  })
  @ApiDataResponse(HttpStatus.OK, AccountPreferencesDoc, 'The choices.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  current(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<AccountPreferencesView> {
    return this.preferences.current(candidate.id);
  }

  @Patch()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Change my language & region choices',
    description:
      'Send only what changes; anything left out keeps its value. An empty body changes nothing. Values outside the listed options are refused (VALIDATION_ERROR). Returns every choice.',
  })
  @ApiDataResponse(HttpStatus.OK, AccountPreferencesDoc, 'Saved.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.forbiddenOrigin, E.rateLimited)
  update(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: UpdateAccountPreferencesDto,
  ): Promise<AccountPreferencesView> {
    return this.preferences.update(candidate.id, body);
  }

  @Put('consent')
  @HttpCode(HttpStatus.OK)
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Save my cookie choices',
    description:
      'Preference and analytics cookies, from the cookie banner, Cookie settings or Privacy › analytics. Strictly necessary cookies are always on. Every save is added to the consent history (when, the choices and where they were made), kept for compliance and included in Download your data. Returns every choice.',
  })
  @ApiDataResponse(HttpStatus.OK, AccountPreferencesDoc, 'Saved.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.forbiddenOrigin, E.rateLimited)
  saveConsent(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: SaveConsentDto,
  ): Promise<AccountPreferencesView> {
    return this.preferences.saveConsent(candidate.id, body);
  }
}
