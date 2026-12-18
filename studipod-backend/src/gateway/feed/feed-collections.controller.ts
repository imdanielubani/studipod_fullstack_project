import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CreateCollectionDto, UpdateCollectionDto } from './dto/feed-collections.dto';
import {
  FeedCollectionDoc,
  FeedCollectionListDoc,
  FeedCollectionPageDoc,
} from './dto/feed-collections.responses';
import { CursorQueryDto } from './dto/feed.dto';
import { FEED_COLLECTION_DOC_ERRORS as E } from './feed-collections.docs';
import { FEED_COLLECTION_RULES as RULES } from './feed-collections.rules';
import {
  FeedCollectionsService,
  type FeedCollectionListView,
  type FeedCollectionPageView,
  type FeedCollectionView,
} from './feed-collections.service';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const PERSON_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A candidate.' });
const COLLECTION_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A collection.' });
const UUID = new ParseUUIDPipe();

/**
 * Collections on webapp profiles: named sets of a candidate's own posts and reels. Like the
 * profile grid they have no 24-hour limit, and everyone sees only the posts in them they may
 * see on that profile.
 */
@ApiTags('Feed')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'feed', version: '1' })
@UseGuards(CandidateAuthGuard)
export class FeedCollectionsController {
  constructor(private readonly collections: FeedCollectionsService) {}

  @Get('collections')
  @ApiOperation({
    summary: 'My collections',
    description:
      'The candidate’s own collections, oldest first, including ones with no posts in them.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedCollectionListDoc, 'Their collections.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  mine(@CurrentCandidate() candidate: Candidate): Promise<FeedCollectionListView> {
    return this.collections.list(candidate.id, candidate.id);
  }

  @Get('people/:id/collections')
  @PERSON_ID
  @ApiOperation({
    summary: 'A profile’s collections',
    description:
      'Oldest first. Each counts and shows only posts the candidate may see on that profile; someone else’s collections with none of those are left out.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedCollectionListDoc, 'Their collections.')
  @ApiErrorResponses(E.unauthenticated, E.personNotFound, E.rateLimited)
  personCollections(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<FeedCollectionListView> {
    return this.collections.list(candidate.id, id);
  }

  @Get('collections/:id')
  @COLLECTION_ID
  @ApiOperation({
    summary: 'One collection',
    description: `The collection and the posts in it the candidate may see, in the owner’s order, ${RULES.pageSize} at a time; pass \`nextCursor\` as \`cursor\` for more.`,
  })
  @ApiDataResponse(HttpStatus.OK, FeedCollectionPageDoc, 'The collection and a page of posts.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  collection(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: CursorQueryDto,
  ): Promise<FeedCollectionPageView> {
    return this.collections.get(candidate.id, id, query.cursor);
  }

  @Post('collections')
  @ApiOperation({
    summary: 'New collection',
    description: `A title and the candidate’s own posts and reels, in order. Up to ${RULES.maxCollections} collections of up to ${RULES.maxPosts} posts each.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedCollectionDoc, 'The collection.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.nameTaken, E.limitReached, E.rateLimited)
  create(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateCollectionDto,
  ): Promise<FeedCollectionView> {
    return this.collections.create(candidate.id, body);
  }

  @Patch('collections/:id')
  @COLLECTION_ID
  @ApiOperation({
    summary: 'Change my collection',
    description:
      'Renames it, and when `postIds` is given replaces its posts with that list, in that order. The candidate’s own collections only.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedCollectionDoc, 'The collection.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.nameTaken, E.rateLimited)
  update(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: UpdateCollectionDto,
  ): Promise<FeedCollectionView> {
    return this.collections.update(candidate.id, id, body);
  }

  @Delete('collections/:id')
  @COLLECTION_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my collection',
    description: 'The posts in it stay on the candidate’s profile.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.collections.remove(candidate.id, id);
  }
}
