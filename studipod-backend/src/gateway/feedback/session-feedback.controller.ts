import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { FeedbackDto } from './dto/feedback.dto';
import { FeedbackStateDoc } from './dto/feedback.responses';
import { FEEDBACK_DOC_ERRORS as E } from './feedback.docs';
import { SessionFeedbackService, type FeedbackStateView } from './session-feedback.service';

type Candidate = AuthenticatedCandidate;
const SESSION_ID = ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });
const UUID = new ParseUUIDPipe();

/**
 * Webapp session feedback: "Rate your session" after a completed session. One per person per
 * session, within 7 days of the end, editable for 24 hours. Private to StudiPod: the other
 * participants never see the rating, tags or comment.
 */
@ApiTags('Session feedback')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'sessions', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SessionFeedbackController {
  constructor(private readonly feedback: SessionFeedbackService) {}

  @Get(':id/feedback')
  @SESSION_ID
  @ApiOperation({
    summary: 'Feedback on a session',
    description:
      'Whether the candidate can give feedback now (open), already gave it (given, with what they gave), missed the 7 days (closed) or can’t (unavailable), with the people they studied with and the options.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedbackStateDoc, 'The feedback state.')
  @ApiErrorResponses(E.unauthenticated, E.sessionNotFound, E.rateLimited)
  state(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<FeedbackStateView> {
    return this.feedback.state(candidate.id, id);
  }

  @Post(':id/feedback')
  @StrictRateLimit()
  @SESSION_ID
  @ApiOperation({
    summary: 'Give feedback',
    description:
      'Once, within 7 days of the end of a completed session the candidate took part in. A report, when sent, goes to Moderation (source "sessions") and stays confidential.',
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedbackStateDoc, 'Given.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.sessionNotFound,
    E.unavailable,
    E.closed,
    E.alreadyGiven,
    E.rateLimited,
  )
  give(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: FeedbackDto,
  ): Promise<FeedbackStateView> {
    return this.feedback.give(candidate.id, id, body);
  }

  @Put(':id/feedback')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @SESSION_ID
  @ApiOperation({
    summary: 'Change feedback',
    description:
      'Replaces the rating, tags, comment and “study again” within 24 hours of first giving it. A report can be added if none was sent yet.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedbackStateDoc, 'Changed.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.sessionNotFound,
    E.notFound,
    E.editClosed,
    E.alreadyReported,
    E.rateLimited,
  )
  edit(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: FeedbackDto,
  ): Promise<FeedbackStateView> {
    return this.feedback.edit(candidate.id, id, body);
  }
}
