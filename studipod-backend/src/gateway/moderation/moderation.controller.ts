import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import {
  ApiDataResponse,
  ApiErrorResponses,
  ApiTrustedOriginHeaders,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { AppealDto, TokenAppealDto, TokenQueryDto } from './dto/moderation.dto';
import {
  NoticeDoc,
  StandingDoc,
  TokenAppealResultDoc,
  TokenDecisionViewDoc,
} from './dto/moderation.responses';
import { MODERATION_DOC_ERRORS as E } from './moderation.docs';
import { ModerationService, type NoticeView, type StandingView } from './moderation.service';

const UUID = new ParseUUIDPipe();

/**
 * The candidate's account standing: decisions Moderation made about them, a messaging
 * restriction, appeals, and updates on reports they sent. Two public routes let suspended or
 * blocked people appeal with the one-time link from their email.
 */
@ApiTags('Moderation')
@Controller({ path: 'moderation', version: '1' })
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('me')
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'My account standing',
    description:
      'A running messaging restriction, notices about decisions (last 90 days, newest first, with their appeal) and what happened to reports the candidate sent (closed in the last 30 days). Never includes the administrator’s note or name.',
  })
  @ApiDataResponse(HttpStatus.OK, StandingDoc, 'The standing.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  standing(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<StandingView> {
    return this.moderation.standing(candidate.id);
  }

  @Post('notices/:id/seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ApiOperation({ summary: 'Notice seen', description: 'Stops the notice banner showing.' })
  @ApiNoContentResponse({ description: 'Seen.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async seen(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.moderation.seen(candidate.id, id);
  }

  @Post('appeals')
  @HttpCode(HttpStatus.CREATED)
  @StrictRateLimit()
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'Appeal a decision',
    description:
      'Within 14 days of the decision, once per decision. Someone who wasn’t part of the decision answers it.',
  })
  @ApiDataResponse(HttpStatus.CREATED, NoticeDoc, 'The notice with its appeal.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.appealClosed,
    E.alreadyAppealed,
    E.rateLimited,
  )
  appeal(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: AppealDto,
  ): Promise<NoticeView> {
    return this.moderation.appeal(candidate.id, body.decisionId, body.message);
  }

  @Get('appeals/by-token')
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Decision behind an appeal link (public)',
    description:
      'For suspended or blocked people, who can’t log in. The token comes from the link in their email and works for 14 days.',
  })
  @ApiDataResponse(HttpStatus.OK, TokenDecisionViewDoc, 'The decision.')
  @ApiErrorResponses(E.validation, E.invalidToken, E.forbiddenOrigin, E.rateLimited)
  tokenDecision(@Query() query: TokenQueryDto) {
    return this.moderation.tokenDecision(query.token);
  }

  @Post('appeals/by-token')
  @HttpCode(HttpStatus.CREATED)
  @StrictRateLimit()
  @UseGuards(TrustedOriginGuard)
  @ApiTrustedOriginHeaders()
  @ApiOperation({
    summary: 'Appeal with the link (public)',
    description: 'Sends the appeal. Each decision can be appealed once.',
  })
  @ApiDataResponse(HttpStatus.CREATED, TokenAppealResultDoc, 'The appeal was sent.')
  @ApiErrorResponses(
    E.validation,
    E.invalidToken,
    E.appealClosed,
    E.alreadyAppealed,
    E.forbiddenOrigin,
    E.rateLimited,
  )
  appealByToken(@Body() body: TokenAppealDto) {
    return this.moderation.appealByToken(body.token, body.message);
  }
}
