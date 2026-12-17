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
import { BlockDto, DiscoverQueryDto, ReportDto, SendRequestDto } from './dto/partners.dto';
import {
  BlockListDoc,
  CandidateProfileDoc,
  DiscoverPageDoc,
  PartnerDoc,
  PartnerListDoc,
  PartnersOverviewDoc,
  RequestsDoc,
  SentRequestDoc,
  SuggestableTimesDoc,
} from './dto/partners.responses';
import { PARTNERS_DOC_ERRORS as E } from './partners.docs';
import { PartnerConnectionsService, type BlockedView } from './partner-connections.service';
import {
  PartnersDiscoverService,
  type DiscoverPageView,
  type PartnersOverviewView,
} from './partners-discover.service';
import {
  PartnerRequestsService,
  type RequestsView,
  type SentRequestView,
} from './partner-requests.service';
import type { CandidateProfileView, PartnerView } from './partner-views';
import type { SuggestableTimesView } from './partner-times';

type Candidate = AuthenticatedCandidate;
const ID_PARAM = (name: string) =>
  ApiParam({ name, example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });
const UUID = new ParseUUIDPipe();

/**
 * Find partners in the webapp: Discover, the profile popup, connection requests,
 * My partners, and blocking and reporting. Rules (scores, limits, expiry) come from
 * the admin Matching › Configuration page. Every route needs the candidate access token.
 */
@ApiTags('Find partners')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'partners', version: '1' })
@UseGuards(CandidateAuthGuard)
export class PartnersController {
  constructor(
    private readonly discovery: PartnersDiscoverService,
    private readonly requests: PartnerRequestsService,
    private readonly connections: PartnerConnectionsService,
  ) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Find partners: set-up',
    description:
      'The candidate’s exams, filter choices, the rules from Matching › Configuration (Discover has no default filters: it starts with none), this week’s request allowance and the counts on the tabs. `viewer` says whether the candidate has a timezone and exam days: without them the timezone filter and “Match my schedule” are ignored.',
  })
  @ApiDataResponse(HttpStatus.OK, PartnersOverviewDoc, 'Everything the page needs before listing.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  overview(@CurrentCandidate() candidate: Candidate): Promise<PartnersOverviewView> {
    return this.discovery.overview(candidate.id);
  }

  @Get('discover')
  @ApiOperation({
    summary: 'Discover candidates',
    description:
      'People preparing for the chosen exam who may be shown, scored against the candidate, filtered, searched and ordered. Partners are found by exam only: profession and education level never decide who is listed, the score or the reasons on the card (they are shown only as who someone is). The old `education` filter is accepted from older webapps and ignored. Without `examId` (“All my exams”, where the webapp starts with no filters) it is everyone preparing for any of the candidate’s exams, each person once, scored on the shared exam that matches them best; the card’s `examId` and `examName` say which. Everyone sharing an exam is listed whatever their score. `recommended=true` (Home’s Recommended partners) puts people at or above the minimum score in Matching › Configuration first and fills the rest of the page with the best of the others. Partners are never listed, on any exam or under “All my exams”: a partnership is between two people, whichever exam they connected on. People who sent the candidate a pending request are never listed either (they wait in Requests until accepted or declined). A request the candidate sent shows on every exam as `relation: requested`. `facets` lists the languages and countries among them for the Language and Country choices. `country` wins over `onlyMyCountry` when both are sent. A candidate without exams gets an empty page.',
  })
  @ApiDataResponse(HttpStatus.OK, DiscoverPageDoc, 'One page of cards and the total.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  discover(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: DiscoverQueryDto,
  ): Promise<DiscoverPageView> {
    return this.discovery.discover(candidate.id, query);
  }

  @Get('candidates/:id')
  @ID_PARAM('id')
  @ApiOperation({
    summary: 'A candidate’s profile',
    description:
      'The profile popup with the compatibility breakdown. Opens for anyone Discover lists (sharing an exam, not invite only, whatever the score) and for partners and people with a request either way. `exams` lists every exam a partner prepares for (only the shared ones for anyone else), with `shared` marking the candidate’s own. `availability` (“I’m available to study”) lists their study times still ahead with the real moments, or `visible: false` and no times when they turned off “When you’re usually free”. Hidden details (profession, level, exam date) are left out as the person chose. The breakdown covers exam, availability, subjects, weak areas and timezone; profession is shown as who they are, never as a reason to match.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateProfileDoc, 'The profile.')
  @ApiErrorResponses(E.unauthenticated, E.partnerNotFound, E.rateLimited)
  profile(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<CandidateProfileView> {
    return this.discovery.profile(candidate.id, id);
  }

  @Get('candidates/:id/times')
  @ID_PARAM('id')
  @ApiOperation({
    summary: 'Times to suggest with a request',
    description:
      'For the Connect popup’s “Suggest times”: the candidate’s own study times (Availability) still ahead, at most 30. The ones the other person is free for too come first with `bothFree` (“You’re both free”), worked out only when they show their availability, so nothing private is revealed. Opens for anyone whose profile would open.',
  })
  @ApiDataResponse(HttpStatus.OK, SuggestableTimesDoc, 'The candidate’s times to pick from.')
  @ApiErrorResponses(E.unauthenticated, E.partnerNotFound, E.rateLimited)
  times(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<SuggestableTimesView> {
    return this.discovery.suggestableTimes(candidate.id, id);
  }

  @Post('requests')
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Send a connection request',
    description:
      'Counts toward the weekly allowance. The request expires after the days set in Matching › Configuration. One connection per pair of people, whatever the exam: a request to a partner is refused with `ALREADY_CONNECTED`, and while a request between the two waits for a reply (sent either way, on any exam) another is refused with `ALREADY_REQUESTED`. `suggestedTimes` (optional, up to 3) must be the sender’s own study times still ahead, as `GET /v1/partners/candidates/{id}/times` lists them; the recipient sees them on the request in Requests.',
  })
  @ApiDataResponse(HttpStatus.CREATED, SentRequestDoc, 'Sent.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.partnerNotFound,
    E.alreadyConnected,
    E.alreadyRequested,
    E.cooldown,
    E.limitReached,
  )
  send(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: SendRequestDto,
  ): Promise<SentRequestView> {
    return this.requests.send(candidate.id, body);
  }

  @Get('requests')
  @ApiOperation({
    summary: 'Requests received and sent',
    description:
      'Only requests still waiting for a reply, newest first. Each carries the times the sender suggested (`suggestedTimes`, past ones left out), `bothFree` marking the ones both are free for.',
  })
  @ApiDataResponse(HttpStatus.OK, RequestsDoc, 'Received and sent requests.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  listRequests(@CurrentCandidate() candidate: Candidate): Promise<RequestsView> {
    return this.requests.list(candidate.id);
  }

  @Post('requests/:id/accept')
  @ID_PARAM('id')
  @ApiOperation({
    summary: 'Accept a request',
    description:
      'They become partners on every exam: neither appears in the other’s Discover or recommendations again while they stay partners.',
  })
  @ApiDataResponse(HttpStatus.CREATED, PartnerDoc, 'The new partner.')
  @ApiErrorResponses(E.unauthenticated, E.requestNotFound, E.requestNotPending, E.rateLimited)
  accept(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<PartnerView> {
    return this.requests.accept(candidate.id, id);
  }

  @Post('requests/:id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID_PARAM('id')
  @ApiOperation({
    summary: 'Decline a request',
    description: 'Private: the sender isn’t told why.',
  })
  @ApiNoContentResponse({ description: 'Declined.' })
  @ApiErrorResponses(E.unauthenticated, E.requestNotFound, E.requestNotPending, E.rateLimited)
  decline(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.requests.decline(candidate.id, id);
  }

  @Delete('requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID_PARAM('id')
  @ApiOperation({
    summary: 'Withdraw a sent request',
    description: 'It still counts toward the weekly allowance.',
  })
  @ApiNoContentResponse({ description: 'Withdrawn.' })
  @ApiErrorResponses(E.unauthenticated, E.requestNotFound, E.requestNotPending, E.rateLimited)
  withdraw(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.requests.withdraw(candidate.id, id);
  }

  @Get()
  @ApiOperation({
    summary: 'My partners',
    description:
      'Newest partner first. `examName` is the exam they connected on; `exams` lists every exam the partner prepares for, with `shared` marking the ones the candidate prepares for too.',
  })
  @ApiDataResponse(HttpStatus.OK, PartnerListDoc, 'The partners.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  partners(@CurrentCandidate() candidate: Candidate): Promise<{ items: PartnerView[] }> {
    return this.connections.partners(candidate.id);
  }

  @Get('blocks')
  @ApiOperation({
    summary: 'Blocked users',
    description: 'Settings › Blocked users, newest first.',
  })
  @ApiDataResponse(HttpStatus.OK, BlockListDoc, 'The people this candidate blocked.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  blocks(@CurrentCandidate() candidate: Candidate): Promise<{ items: BlockedView[] }> {
    return this.connections.blocks(candidate.id);
  }

  @Post('blocks')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Block someone',
    description:
      'Neither sees the other in Discover and they can’t connect. Ends a partnership and withdraws pending requests between them. Blocking twice is fine. The person isn’t told. A new block lets the StudiPod team know in Moderation (a block signal on a case about the person, never naming who blocked); several different people blocking the same person raise it.',
  })
  @ApiNoContentResponse({ description: 'Blocked.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.partnerNotFound, E.rateLimited)
  block(@CurrentCandidate() candidate: Candidate, @Body() body: BlockDto): Promise<void> {
    return this.connections.block(candidate.id, body);
  }

  @Delete('blocks/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID_PARAM('userId')
  @ApiOperation({
    summary: 'Unblock someone',
    description:
      'They aren’t told. Unblocking twice is fine. What Moderation was told about the block stays, marked as unblocked.',
  })
  @ApiNoContentResponse({ description: 'Unblocked.' })
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  unblock(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    return this.connections.unblock(candidate.id, userId);
  }

  @Post('reports')
  @StrictRateLimit()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Report someone',
    description:
      'Confidential; reviewed by the Moderation team. Can block them at the same time (`alsoBlock`): the block joins the report’s case without a second alert.',
  })
  @ApiNoContentResponse({ description: 'Reported.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.partnerNotFound, E.rateLimited)
  report(@CurrentCandidate() candidate: Candidate, @Body() body: ReportDto): Promise<void> {
    return this.connections.report(candidate.id, body);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID_PARAM('userId')
  @ApiOperation({
    summary: 'Remove a partner',
    description: 'They can’t message each other until they reconnect. The other person isn’t told.',
  })
  @ApiNoContentResponse({ description: 'Removed.' })
  @ApiErrorResponses(E.unauthenticated, E.partnerNotFound, E.rateLimited)
  remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    return this.connections.remove(candidate.id, userId);
  }
}
