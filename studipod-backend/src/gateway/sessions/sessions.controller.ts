import {
  Body,
  Controller,
  Delete,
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
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  CancelSessionDto,
  CreateSessionDto,
  DisputeDto,
  FreeTimesQueryDto,
  NewTimeDto,
  NoShowDto,
} from './dto/sessions.dto';
import { FreeTimesDoc, SessionDoc, SessionsListDoc } from './dto/sessions.responses';
import { SESSIONS_DOC_ERRORS as E } from './sessions.docs';
import { SessionActionsService } from './session-actions.service';
import { SessionsService, type FreeTimesView, type SessionsListView } from './sessions.service';
import type { SessionView } from './session-views';

type Candidate = AuthenticatedCandidate;
const SESSION_ID = ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });
const UUID = new ParseUUIDPipe();

/**
 * Webapp Sessions: Upcoming, Requests and History, New session and Practise now, answering,
 * suggesting another time, cancelling, no-shows and disputes. Rules come from the admin
 * Bookings › Booking settings page. Every route needs the candidate access token.
 */
@ApiTags('Sessions')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'sessions', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly actions: SessionActionsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My sessions',
    description:
      'Upcoming (confirmed), incoming (waiting for the candidate’s answer, including a new time someone suggested), sent (proposed by the candidate) and history, with the booking rules and this week’s allowance. Lapsed proposals and finished sessions are brought up to date first.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionsListDoc, 'The lists.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  list(@CurrentCandidate() candidate: Candidate): Promise<SessionsListView> {
    return this.sessions.list(candidate.id);
  }

  @Get('free-times')
  @ApiOperation({
    summary: 'Times we’re all free',
    description:
      'Where the exam days the candidate and these partners chose overlap (each in their own time zone), minus their confirmed sessions, cut into slots of the session length. At most 20.',
  })
  @ApiDataResponse(HttpStatus.OK, FreeTimesDoc, 'The slots, earliest first.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notAllowed, E.rateLimited)
  freeTimes(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: FreeTimesQueryDto,
  ): Promise<FreeTimesView> {
    return this.sessions.freeTimes(candidate.id, query);
  }

  @Get(':id')
  @SESSION_ID
  @ApiOperation({ summary: 'One session', description: 'With its timeline.' })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'The session.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  get(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<SessionView> {
    return this.sessions.get(candidate.id, id);
  }

  @Post()
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Propose a session',
    description:
      'New session (booked) or Practise now (instant: one partner, starts when they accept, the invitation lapses after the seconds in Booking settings). Invitees must be partners. Counts toward the weekly limit.',
  })
  @ApiDataResponse(HttpStatus.CREATED, SessionDoc, 'Proposed.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notAllowed, E.restricted, E.weeklyLimit)
  create(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateSessionDto,
  ): Promise<SessionView> {
    return this.sessions.create(candidate.id, body);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Accept',
    description: 'Accept the invitation, or the new time someone else suggested.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Accepted.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.invalidState, E.rateLimited)
  accept(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<SessionView> {
    return this.actions.accept(candidate.id, id);
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Decline',
    description: 'Decline the invitation, or a new time someone suggested (the old time stays).',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Declined.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.invalidState, E.rateLimited)
  decline(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<SessionView> {
    return this.actions.decline(candidate.id, id);
  }

  @Post(':id/new-time')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Suggest another time',
    description:
      'Reschedule, or answer a proposal with another time. The current time stands until someone else accepts.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Suggested.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.invalidState, E.rateLimited)
  newTime(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: NewTimeDto,
  ): Promise<SessionView> {
    return this.actions.newTime(candidate.id, id, body.startsAt);
  }

  @Delete(':id/request')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SESSION_ID
  @ApiOperation({
    summary: 'Withdraw a proposal',
    description: 'The organiser only, before it is confirmed.',
  })
  @ApiNoContentResponse({ description: 'Withdrawn.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.notAllowed, E.invalidState, E.rateLimited)
  withdraw(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.actions.withdraw(candidate.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Cancel',
    description:
      'Within the late window (Booking settings) it counts against reliability. The message goes to the other participants only. In a group session that carries on, the candidate leaves instead.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Cancelled.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.invalidState,
    E.rateLimited,
  )
  cancel(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: CancelSessionDto,
  ): Promise<SessionView> {
    return this.actions.cancel(candidate.id, id, body);
  }

  @Post(':id/no-show')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Mark a no-show',
    description:
      'From the start plus the no-show delay until a day after the end. Counts against their reliability; they can dispute it.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Marked.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.tooEarly,
    E.invalidState,
    E.rateLimited,
  )
  noShow(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: NoShowDto,
  ): Promise<SessionView> {
    return this.actions.noShow(candidate.id, id, body.userId);
  }

  @Post(':id/dispute')
  @HttpCode(HttpStatus.OK)
  @SESSION_ID
  @ApiOperation({
    summary: 'Dispute a no-show',
    description:
      'Only the candidate marked as a no-show, once, within 7 days. The message goes to the StudiPod team.',
  })
  @ApiDataResponse(HttpStatus.OK, SessionDoc, 'Disputed.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.alreadyDisputed,
    E.invalidState,
    E.rateLimited,
  )
  dispute(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: DisputeDto,
  ): Promise<SessionView> {
    return this.actions.dispute(candidate.id, id, body);
  }
}
