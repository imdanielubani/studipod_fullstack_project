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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  AddCommentDto,
  ConnectionsQueryDto,
  CreatePostDto,
  CreateReelDto,
  CursorQueryDto,
  DismissDto,
  FeedReportDto,
  HomeQueryDto,
  NewCountQueryDto,
  ReelsQueryDto,
  StartDirectUploadDto,
  UpdatePostDto,
} from './dto/feed.dto';
import {
  CommentPageDoc,
  ConnectionsPageDoc,
  FeedCommentDoc,
  FeedDirectUploadDoc,
  FeedPageDoc,
  FeedPostDoc,
  FeedProfileDoc,
  FeedUploadDoc,
  LikersPageDoc,
  LikeStateDoc,
  MutesDoc,
  NewCountDoc,
  PartnerReelsDoc,
  PostingStatusDoc,
  SaveStateDoc,
  ShareCountDoc,
} from './dto/feed.responses';
import {
  FeedCommentsService,
  type CommentLikeView,
  type CommentPageView,
} from './feed-comments.service';
import { FeedCollectionsService } from './feed-collections.service';
import { FeedEngageService, type LikersPageView, type LikeStateView } from './feed-engage.service';
import {
  FeedPeopleService,
  type ConnectionsPageView,
  type FeedProfileView,
} from './feed-people.service';
import { FeedPostingService, type FeedPostingStatusView } from './feed-posting.service';
import { FeedReadService, type FeedPageView, type PartnerReelsView } from './feed-read.service';
import { FeedStoriesService } from './feed-stories.service';
import {
  FeedUploadsService,
  type FeedDirectUploadView,
  type FeedUploadView,
} from './feed-uploads.service';
import type { FeedCommentView, FeedPostView } from './feed-views';
import { FEED_DOC_ERRORS as E } from './feed.docs';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const POST_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A post or reel.' });
const COMMENT_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A comment.' });
const PERSON_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A candidate.' });
const USER_ID = ApiParam({ name: 'userId', example: EXAMPLE_ID, description: 'A candidate.' });
const UUID = new ParseUUIDPipe();
const MB = 1024 * 1024;

/**
 * Webapp Feed: posts and reels candidates share with their exam, their study partners or
 * everyone. The feed and Reels show the last 24 hours; profiles keep everything. Photos and
 * videos are private and shown through short-lived signed links. Posts and reels go live as
 * soon as they are shared; admin Feed only acts on reports. Every route needs the candidate
 * access token.
 * Blocking and reporting a person use /v1/partners/blocks and /v1/partners/reports.
 */
@ApiTags('Feed')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'feed', version: '1' })
@UseGuards(CandidateAuthGuard)
export class FeedController {
  constructor(
    private readonly reader: FeedReadService,
    private readonly posting: FeedPostingService,
    private readonly uploads: FeedUploadsService,
    private readonly engage: FeedEngageService,
    private readonly comments: FeedCommentsService,
    private readonly people: FeedPeopleService,
    private readonly collections: FeedCollectionsService,
    private readonly stories: FeedStoriesService,
  ) {}

  // ─── Reading ──────────────────────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({
    summary: 'Feed home',
    description:
      'Posts and reels the candidate may see that went live in the last 24 hours, newest first: their own (removed ones, with the reason, show only to them), partners’ posts shared with partners, posts shared with an exam in My exams, and posts shared with everyone. People they muted or unfollowed, posts they hid and blocks either way are left out. 10 at a time; pass `nextCursor` as `cursor` for more.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPageDoc, 'A page of the feed.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  home(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: HomeQueryDto,
  ): Promise<FeedPageView> {
    return this.reader.home(candidate.id, query.cursor, query.limit);
  }

  @Get('new')
  @ApiOperation({
    summary: 'New posts since',
    description: 'How many posts from other people went live after `since` ("3 new posts").',
  })
  @ApiDataResponse(HttpStatus.OK, NewCountDoc, 'The count.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  newCount(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: NewCountQueryDto,
  ): Promise<{ count: number }> {
    return this.reader.newCount(candidate.id, new Date(query.since));
  }

  @Get('status')
  @ApiOperation({
    summary: 'Can I post?',
    description:
      'Whether the candidate can share now (a confirmed email, and posting not paused by an administrator), and their exams for "Exam candidates". Posts and reels go live as soon as they are shared.',
  })
  @ApiDataResponse(HttpStatus.OK, PostingStatusDoc, 'Their posting status.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  status(@CurrentCandidate() candidate: Candidate): Promise<FeedPostingStatusView> {
    return this.posting.status(candidate.id);
  }

  @Get('posts/:id')
  @POST_ID
  @ApiOperation({
    summary: 'One post or reel',
    description: 'Any post the candidate may see, with no 24-hour limit (links, profiles, Saved).',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPostDoc, 'The post.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  post(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<FeedPostView> {
    return this.reader.post(candidate.id, id);
  }

  @Get('reels')
  @ApiOperation({
    summary: 'Reels',
    description:
      'Reels from the last 24 hours, newest first. `forYou`: everyone the candidate may see except their study partners. `partners`: their partners’ reels.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPageDoc, 'A page of reels.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  reels(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: ReelsQueryDto,
  ): Promise<FeedPageView> {
    return this.reader.reels(candidate.id, query.tab ?? 'forYou', query.cursor);
  }

  @Get('reels/partners')
  @ApiOperation({
    summary: 'Partner reels',
    description:
      'The row at the top of the feed: the candidate’s own reels from the last 24 hours, then each study partner’s, unwatched first. Reels in a group are oldest first, the order they play in.',
  })
  @ApiDataResponse(HttpStatus.OK, PartnerReelsDoc, 'Their reels and their partners’.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  partnerReels(@CurrentCandidate() candidate: Candidate): Promise<PartnerReelsView> {
    return this.reader.partnerReels(candidate.id);
  }

  @Get('saved')
  @ApiOperation({
    summary: 'Saved',
    description:
      'Posts and reels the candidate saved, newest save first, with no 24-hour limit. Items they can no longer see leave the list.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPageDoc, 'A page of saved items.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  saved(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: CursorQueryDto,
  ): Promise<FeedPageView> {
    return this.reader.saved(candidate.id, query.cursor);
  }

  @Get('people/:id')
  @PERSON_ID
  @ApiOperation({
    summary: 'A profile',
    description:
      'A candidate’s profile header: counts, whether they have a reel the candidate hasn’t watched, their stories for the ring on the photo (`storyCount` and `hasUnseenStory`; always 0 and false unless they are a study partner or the candidate), whether they are muted or unfollowed, and mutual partners ("Followed by …"). Followers and following are study partners.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedProfileDoc, 'The profile.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  profile(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<FeedProfileView> {
    return this.people.profile(candidate.id, id);
  }

  @Get('people/:id/posts')
  @PERSON_ID
  @ApiOperation({
    summary: 'A profile’s posts',
    description:
      'Everything from this person the candidate may see, newest first, with no 24-hour limit. On their own profile the candidate also sees hidden and removed ones. 30 at a time.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPageDoc, 'A page of posts.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  personPosts(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: CursorQueryDto,
  ): Promise<FeedPageView> {
    return this.reader.personPosts(candidate.id, id, query.cursor);
  }

  @Get('people/:id/connections')
  @PERSON_ID
  @ApiOperation({
    summary: 'Followers or following',
    description:
      'Followers: study partners who see this person’s posts. Following: study partners whose posts they see. A to Z, 20 a page, filtered by `q` (part of a name).',
  })
  @ApiDataResponse(HttpStatus.OK, ConnectionsPageDoc, 'A page of people.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  connections(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: ConnectionsQueryDto,
  ): Promise<ConnectionsPageView> {
    return this.people.connections(candidate.id, id, query.kind, query.page ?? 1, query.q);
  }

  // ─── Sharing ──────────────────────────────────────────────────────────────────────────

  @Post('uploads')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: `A JPG, PNG or WebP photo up to ${RULES.photoMaxBytes / MB} MB, or an MP4 or MOV video up to ${RULES.videoMaxBytes / MB} MB.`,
        },
        poster: {
          type: 'string',
          format: 'binary',
          description: 'Videos: the cover still the composer made (a photo up to 2 MB).',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Upload a photo or video',
    description:
      'Adds one photo or video in the composer, before sharing. The type is read from the contents; photos are turned upright, fitted inside 2160 px and saved again without camera details or location; videos are kept as they are. Stored privately. Use the returned id in POST /v1/feed/posts or /v1/feed/reels within a day.',
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedUploadDoc, 'The upload.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.fileMissing,
    E.fileTooLarge,
    E.fileUnsupported,
    E.videoTooLong,
    E.filesUnavailable,
    E.rateLimited,
  )
  upload(
    @CurrentCandidate() candidate: Candidate,
    @Req() request: FastifyRequest,
  ): Promise<FeedUploadView> {
    return this.uploads.upload(candidate.id, request);
  }

  @Post('uploads/direct')
  @ApiOperation({
    summary: 'Start a video upload straight to storage',
    description: `Step 1 of sending a video without it passing through the API (faster for large files). Declare the type (MP4 or MOV) and exact size (up to ${RULES.videoMaxBytes / MB} MB); the answer is a presigned \`PUT\` link, valid for ${RULES.directUploadLinkSeconds / 60} minutes, bound to that type and size in the private bucket. \`PUT\` the file to \`uploadUrl\` with \`Content-Type: <contentType>\`, then call POST /v1/feed/uploads/direct/{id}/complete. Unfinished ones are deleted after ${RULES.directUploadLifetimeMs / 3_600_000} hours. If this or the PUT fails, POST /v1/feed/uploads still works.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedDirectUploadDoc, 'Where to send the video.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.fileTooLarge,
    E.fileUnsupported,
    E.tooManyUploads,
    E.filesUnavailable,
    E.rateLimited,
  )
  startDirectUpload(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: StartDirectUploadDto,
  ): Promise<FeedDirectUploadView> {
    return this.uploads.startDirect(candidate.id, body);
  }

  @Post('uploads/direct/:id/complete')
  @ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'A direct upload.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: {
        poster: {
          type: 'string',
          format: 'binary',
          description: 'Optional: the cover still the composer made (a photo up to 2 MB).',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Finish a video upload straight to storage',
    description: `Step 2, after the PUT finished. Send no body, or a multipart body with only the cover still. The API checks the stored file (its size and type match what was declared, it is an MP4 or MOV, and a video in a post is at most ${RULES.postVideoMaxSeconds / 60} minutes) by reading only its first bytes and movie header; a file that fails is deleted. Answers like POST /v1/feed/uploads: use the id in POST /v1/feed/posts or /v1/feed/reels within a day.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedUploadDoc, 'The upload.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.directUploadNotFound,
    E.fileMissing,
    E.fileTooLarge,
    E.fileUnsupported,
    E.videoTooLong,
    E.filesUnavailable,
    E.rateLimited,
  )
  completeDirectUpload(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Req() request: FastifyRequest,
  ): Promise<FeedUploadView> {
    return this.uploads.completeDirect(candidate.id, id, request);
  }

  @Post('posts')
  @ApiOperation({
    summary: 'Share a post',
    description: `A caption and up to ${RULES.maxMedia} uploaded photos or videos (at least one of the two), in order, with words for screen readers. It goes live at once.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedPostDoc, 'The post.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.uploadNotFound,
    E.rateLimited,
  )
  createPost(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreatePostDto,
  ): Promise<FeedPostView> {
    return this.posting.createPost(candidate.id, body);
  }

  @Post('reels')
  @ApiOperation({
    summary: 'Share a reel',
    description: `One uploaded video, played from \`startMs\` to \`endMs\` (${RULES.reelMinSeconds} to ${RULES.reelMaxSeconds} seconds), with its cover still. It goes live at once.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedPostDoc, 'The reel.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.postingPaused,
    E.uploadNotFound,
    E.videoTooLong,
    E.rateLimited,
  )
  createReel(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateReelDto,
  ): Promise<FeedPostView> {
    return this.posting.createReel(candidate.id, body);
  }

  @Patch('posts/:id')
  @POST_ID
  @ApiOperation({
    summary: 'Change my post',
    description:
      'The caption (marks it "Edited"), who it is shared with, comments on or off, words for screen readers, and (posts only) the photos and videos: `media` is the full, ordered list after the change, keeping existing ones by `mediaId` and adding new uploads by `uploadId`; ones left out are deleted with their files. Adding, removing or reordering marks it "Edited". The candidate’s own posts only, not removed ones.',
  })
  @ApiDataResponse(HttpStatus.OK, FeedPostDoc, 'The post.')
  @ApiErrorResponses(
    E.validation,
    E.uploadNotFound,
    E.emailNotVerified,
    E.postingPaused,
    E.unauthenticated,
    E.notFound,
    E.rateLimited,
  )
  update(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: UpdatePostDto,
  ): Promise<FeedPostView> {
    return this.posting.update(candidate.id, id, body);
  }

  @Delete('posts/:id')
  @POST_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my post',
    description: 'Deletes the candidate’s own post or reel with its files, comments and likes.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.posting.remove(candidate.id, id);
  }

  // ─── Reacting ─────────────────────────────────────────────────────────────────────────

  @Put('posts/:id/like')
  @POST_ID
  @ApiOperation({ summary: 'Like', description: 'Liking twice is harmless.' })
  @ApiDataResponse(HttpStatus.OK, LikeStateDoc, 'The like and the count.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  like(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<LikeStateView> {
    return this.engage.like(candidate.id, id, true);
  }

  @Delete('posts/:id/like')
  @POST_ID
  @ApiOperation({ summary: 'Unlike' })
  @ApiDataResponse(HttpStatus.OK, LikeStateDoc, 'The like and the count.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  unlike(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<LikeStateView> {
    return this.engage.like(candidate.id, id, false);
  }

  @Get('posts/:id/likes')
  @POST_ID
  @ApiOperation({ summary: 'Liked by', description: 'Newest first, 20 at a time.' })
  @ApiDataResponse(HttpStatus.OK, LikersPageDoc, 'People who liked it.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  likers(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: CursorQueryDto,
  ): Promise<LikersPageView> {
    return this.engage.likers(candidate.id, id, query.cursor);
  }

  @Put('posts/:id/save')
  @POST_ID
  @ApiOperation({ summary: 'Save', description: 'Adds it to Saved on the candidate’s profile.' })
  @ApiDataResponse(HttpStatus.OK, SaveStateDoc, 'Saved.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  save(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<{ isSaved: boolean }> {
    return this.engage.save(candidate.id, id, true);
  }

  @Delete('posts/:id/save')
  @POST_ID
  @ApiOperation({ summary: 'Remove from saved' })
  @ApiDataResponse(HttpStatus.OK, SaveStateDoc, 'Not saved.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  unsave(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<{ isSaved: boolean }> {
    return this.engage.save(candidate.id, id, false);
  }

  @Put('posts/:id/dismissal')
  @POST_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Hide, or not interested',
    description: 'Takes someone else’s post or reel out of the candidate’s feed and Reels.',
  })
  @ApiNoContentResponse({ description: 'Hidden.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.notAllowed, E.rateLimited)
  async dismiss(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: DismissDto,
  ): Promise<void> {
    await this.engage.dismiss(candidate.id, id, body.kind);
  }

  @Delete('posts/:id/dismissal')
  @POST_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Undo hide', description: 'The Undo in the toast.' })
  @ApiNoContentResponse({ description: 'Back in the feed.' })
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async undismiss(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.engage.undismiss(candidate.id, id);
  }

  @Post('posts/:id/shares')
  @POST_ID
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Count a share',
    description: 'The candidate copied the link or sent it in a chat: adds one to `shareCount`.',
  })
  @ApiDataResponse(HttpStatus.OK, ShareCountDoc, 'The new count.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  share(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<{ shareCount: number }> {
    return this.engage.share(candidate.id, id);
  }

  @Put('reels/:id/seen')
  @POST_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Watched a reel', description: 'Turns its outline grey.' })
  @ApiNoContentResponse({ description: 'Marked watched.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async seen(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.engage.seen(candidate.id, id);
  }

  // ─── Comments ─────────────────────────────────────────────────────────────────────────

  @Get('posts/:id/comments')
  @POST_ID
  @ApiOperation({
    summary: 'Comments',
    description: 'Oldest first, 20 at a time, each with its replies.',
  })
  @ApiDataResponse(HttpStatus.OK, CommentPageDoc, 'A page of comments.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  listComments(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: CursorQueryDto,
  ): Promise<CommentPageView> {
    return this.comments.list(candidate.id, id, query.cursor);
  }

  @Post('posts/:id/comments')
  @POST_ID
  @ApiOperation({
    summary: 'Comment or reply',
    description: 'Replies are one level deep: a reply to a reply joins the same thread.',
  })
  @ApiDataResponse(HttpStatus.CREATED, FeedCommentDoc, 'The comment.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.commentsOff, E.rateLimited)
  addComment(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: AddCommentDto,
  ): Promise<FeedCommentView> {
    return this.comments.add(candidate.id, id, body.text, body.parentId);
  }

  @Delete('comments/:id')
  @COMMENT_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a comment',
    description: 'The candidate’s own comment, or any comment on their post, with its replies.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async removeComment(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.comments.remove(candidate.id, id);
  }

  @Put('comments/:id/like')
  @COMMENT_ID
  @ApiOperation({
    summary: 'Like a comment',
    description:
      'Liking twice is harmless. The comment’s author gets a `feed.comment-like` notice (in-app and push, grouped per comment, once per person; never for your own like or between people who blocked each other).',
  })
  @ApiDataResponse(HttpStatus.OK, LikeStateDoc, 'The like and the count.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  likeComment(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<CommentLikeView> {
    return this.comments.like(candidate.id, id, true);
  }

  @Delete('comments/:id/like')
  @COMMENT_ID
  @ApiOperation({ summary: 'Unlike a comment' })
  @ApiDataResponse(HttpStatus.OK, LikeStateDoc, 'The like and the count.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  unlikeComment(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<CommentLikeView> {
    return this.comments.like(candidate.id, id, false);
  }

  // ─── Safety ───────────────────────────────────────────────────────────────────────────

  @Post('reports')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Report a post, reel, comment, collection or story',
    description:
      'Goes to admin Feed. The author is never told who reported it. Reporting the same thing again keeps the first report. A collection is reported for its title; only someone else’s collection the candidate can open. A story: only a study partner’s story that hasn’t run out.',
  })
  @ApiNoContentResponse({ description: 'Reported.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.notAllowed, E.rateLimited)
  async report(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: FeedReportDto,
  ): Promise<void> {
    if (body.type === 'collection') {
      await this.collections.report(candidate.id, body.id, body.reason, body.note);
      return;
    }
    if (body.type === 'story') {
      await this.stories.report(candidate.id, body.id, body.reason, body.note);
      return;
    }
    await this.engage.report(
      candidate.id,
      { type: body.type, id: body.id },
      body.reason,
      body.note,
    );
  }

  @Get('mutes')
  @ApiOperation({ summary: 'Muted people', description: 'Settings › Muted and blocked.' })
  @ApiDataResponse(HttpStatus.OK, MutesDoc, 'People the candidate muted.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  mutes(@CurrentCandidate() candidate: Candidate) {
    return this.engage.mutes(candidate.id);
  }

  @Put('mutes/:userId')
  @USER_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Mute',
    description: 'Their posts and reels stop showing. They aren’t told.',
  })
  @ApiNoContentResponse({ description: 'Muted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.notAllowed, E.rateLimited)
  async mute(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    await this.engage.mute(candidate.id, userId, true);
  }

  @Delete('mutes/:userId')
  @USER_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unmute' })
  @ApiNoContentResponse({ description: 'Unmuted.' })
  @ApiErrorResponses(E.unauthenticated, E.notAllowed, E.rateLimited)
  async unmute(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    await this.engage.mute(candidate.id, userId, false);
  }

  @Put('unfollows/:userId')
  @USER_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Unfollow a partner',
    description: 'They stay a study partner; their posts leave the candidate’s feed.',
  })
  @ApiNoContentResponse({ description: 'Unfollowed.' })
  @ApiErrorResponses(E.unauthenticated, E.notAllowed, E.rateLimited)
  async unfollow(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    await this.engage.unfollow(candidate.id, userId, true);
  }

  @Delete('unfollows/:userId')
  @USER_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Follow again' })
  @ApiNoContentResponse({ description: 'Following again.' })
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async refollow(
    @CurrentCandidate() candidate: Candidate,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    await this.engage.unfollow(candidate.id, userId, false);
  }
}
