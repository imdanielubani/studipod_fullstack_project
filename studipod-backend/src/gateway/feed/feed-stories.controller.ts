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
  Put,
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
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { FEED_STORY_RULES as RULES } from '../../modules/feed/feed.constants';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CreateStoryDto } from './dto/feed-stories.dto';
import {
  FeedStoryDoc,
  PersonStoriesDoc,
  StoryTrayDoc,
  StoryViewersDoc,
} from './dto/feed-stories.responses';
import { CursorQueryDto } from './dto/feed.dto';
import { FEED_STORY_DOC_ERRORS as E } from './feed-stories.docs';
import {
  FeedStoriesService,
  type FeedStoryView,
  type PersonStoriesView,
  type StoryTrayView,
  type StoryViewersView,
} from './feed-stories.service';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const STORY_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A story.' });
const PERSON_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A candidate.' });
const UUID = new ParseUUIDPipe();
const HOURS = RULES.lifetimeMs / 3_600_000;

/**
 * Stories in the webapp Feed: one photo or short video shared with study partners for
 * 24 hours, separate from posts and reels. Only study partners (and the owner) ever see them,
 * never across a block. They go live at once; admin Feed acts on reports
 * (POST /v1/feed/reports with type `story`). Nobody is notified when a story is shared.
 */
@ApiTags('Feed')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'feed', version: '1' })
@UseGuards(CandidateAuthGuard)
export class FeedStoriesController {
  constructor(private readonly stories: FeedStoriesService) {}

  @Get('stories')
  @ApiOperation({
    summary: 'Story tray',
    description: `The circles at the top of the Feed. \`mine\` (“Your story”) always comes first, even with no stories. \`people\`: study partners with stories from the last ${HOURS} hours, those with a story the candidate hasn’t opened first, then the newest first. Partners they muted or unfollowed in the Feed and blocks either way are left out. Open someone with GET /v1/feed/people/{id}/stories.`,
  })
  @ApiDataResponse(HttpStatus.OK, StoryTrayDoc, 'The tray.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  tray(@CurrentCandidate() candidate: Candidate): Promise<StoryTrayView> {
    return this.stories.tray(candidate.id);
  }

  @Get('people/:id/stories')
  @PERSON_ID
  @ApiOperation({
    summary: 'Someone’s stories',
    description: `A study partner’s (or the candidate’s own) stories from the last ${HOURS} hours, oldest first, the order they play in. Empty when they have none. Anyone else: not found.`,
  })
  @ApiDataResponse(HttpStatus.OK, PersonStoriesDoc, 'Their stories.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  personStories(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<PersonStoriesView> {
    return this.stories.personStories(candidate.id, id);
  }

  @Post('stories')
  @ApiOperation({
    summary: 'Share a story',
    description: `One uploaded photo, or a video up to ${RULES.videoMaxSeconds} seconds, with optional words. It goes live at once for ${HOURS} hours, for the candidate’s study partners only. Up to ${RULES.maxPerDay} a day.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedStoryDoc, 'The story.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.uploadNotFound,
    E.videoTooLong,
    E.tooManyStories,
    E.rateLimited,
  )
  create(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateStoryDto,
  ): Promise<FeedStoryView> {
    return this.stories.create(candidate.id, body);
  }

  @Delete('stories/:id')
  @STORY_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my story',
    description: 'Deletes the candidate’s own story with its file and who saw it.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.stories.remove(candidate.id, id);
  }

  @Put('stories/:id/view')
  @STORY_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Saw a story',
    description:
      'The candidate opened a partner’s story: its owner sees them among the viewers and the circle turns grey once every story is seen. Twice, or on your own story, is harmless.',
  })
  @ApiNoContentResponse({ description: 'Marked seen.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async view(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.stories.markViewed(candidate.id, id);
  }

  @Get('stories/:id/viewers')
  @STORY_ID
  @ApiOperation({
    summary: 'Who saw my story',
    description: `The candidate’s own story only: partners who opened it, newest first, ${RULES.viewersPageSize} at a time. Blocks either way are left out.`,
  })
  @ApiDataResponse(HttpStatus.OK, StoryViewersDoc, 'A page of viewers.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  viewers(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: CursorQueryDto,
  ): Promise<StoryViewersView> {
    return this.stories.viewers(candidate.id, id, query.cursor);
  }
}
