import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import type { PermissionKey } from '../permissions/permission-catalogue';
import { AdminFeedAccessService } from './admin-feed-access.service';
import {
  AdminFeedActionsService,
  type FeedChangeResponse,
  type FeedChangeResult,
} from './admin-feed-actions.service';
import type { FeedChallengeView } from './admin-feed-challenges.service';
import type { CollectionView } from './admin-feed-collection-views';
import { AdminFeedCollectionsService, type CollectionPage } from './admin-feed-collections.service';
import { AdminFeedConfirmService } from './admin-feed-confirm.service';
import { AdminFeedStoriesService, type StoryPage } from './admin-feed-stories.service';
import type { StoryView } from './admin-feed-story-views';
import { AdminFeedItemsService } from './admin-feed-items.service';
import {
  AdminFeedListsService,
  type AccessPage,
  type ActivityPage,
  type CommentPage,
  type ContentPage,
  type FeedFilters,
  type PhotoPage,
} from './admin-feed-lists.service';
import type { CommentView, ContentView, PhotoView } from './admin-feed-views';
import { ADMIN_FEED_DOC_ERRORS as E } from './admin-feed.docs';
import {
  AccessQueryDto,
  ActivityQueryDto,
  ChangePauseEndDto,
  CollectionActionParams,
  CollectionChangeDto,
  CollectionsQueryDto,
  CommentActionParams,
  CommentsQueryDto,
  ContentActionParams,
  ContentDetailQueryDto,
  ContentQueryDto,
  FeedCodeDto,
  FeedDecisionDto,
  FeedOptionalReasonDto,
  FeedReasonDto,
  PausePostingDto,
  PhotoActionParams,
  PhotosQueryDto,
  StoriesQueryDto,
  StoryActionParams,
} from './dto/admin-feed.dto';
import {
  FeedAccessPageDoc,
  FeedActivityPageDoc,
  FeedChallengeDoc,
  FeedChallengeWrapDoc,
  FeedChangeDoc,
  FeedCollectionDoc,
  FeedCollectionPageDoc,
  FeedCommentDoc,
  FeedCommentPageDoc,
  FeedContentDoc,
  FeedContentPageDoc,
  FeedFiltersDoc,
  FeedPhotoDoc,
  FeedPhotoPageDoc,
  FeedStoryDoc,
  FeedStoryPageDoc,
  FeedSummaryDoc,
} from './dto/admin-feed.responses';

type Admin = AuthenticatedAdministrator;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const ID = ApiParam({ name: 'id', example: EXAMPLE_ID });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('feed.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const change = (
  permission: PermissionKey,
  summary: string,
  description: string,
  ...errors: DocumentedError[]
) =>
  applyDecorators(
    HttpCode(HttpStatus.OK),
    RequirePermissions('feed.view', permission),
    ApiOperation({ summary, description: `${description} Recorded in Activity and audited.` }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation, ...errors),
  );

const CODE_ERRORS = [E.codeIncorrect, E.codeExpired, E.challengeExpired, E.accountLocked] as const;
const KEBAB_TO_ACTION = {
  'comments-off': 'commentsOff',
  'comments-on': 'commentsOn',
  'ask-description': 'askDescription',
} as const;
const actionOf = <T extends string>(param: string) =>
  ((KEBAB_TO_ACTION as Record<string, string>)[param] ?? param) as T;

/**
 * Sidebar › Feed: posts, reels, comments and photos candidates share, who may post, and
 * every action an administrator took. Reading needs feed.view; hiding, removing, restoring,
 * comments, photos and decisions need feed.act; pausing posting needs feed.posting_access.
 * Posts and reels go live as soon as they are shared. Removing a post, reel or comment,
 * every decision, pausing someone and changing when a pause ends need the emailed code. The
 * people who report something are never named. Profile collections are moderated here too,
 * only after reports: removing one needs the emailed code. Stories (shared with study partners
 * for 24 hours) too: removing one needs the emailed code. Reports about a person's profile go
 * to Moderation, not here.
 */
@ApiTags('Admin feed')
@ApiBearerAuth('accessToken')
@ApiExtraModels(FeedChallengeWrapDoc, FeedChangeDoc)
@Controller({ path: 'admin/feed', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminFeedController {
  constructor(
    private readonly lists: AdminFeedListsService,
    private readonly items: AdminFeedItemsService,
    private readonly actions: AdminFeedActionsService,
    private readonly access: AdminFeedAccessService,
    private readonly codes: AdminFeedConfirmService,
    private readonly collections: AdminFeedCollectionsService,
    private readonly stories: AdminFeedStoriesService,
  ) {}

  @Get('summary')
  @view(
    'Feed summary',
    'Live posts, reels, comments, photos, profile collections and stories with reports waiting: the sidebar count.',
  )
  @ApiDataResponse(HttpStatus.OK, FeedSummaryDoc, 'The count.')
  async summary(): Promise<{ waiting: number }> {
    return { waiting: await this.lists.waiting() };
  }

  @Get('filters')
  @view(
    'Filter choices',
    'Exams posts were shared with, exams of paused candidates, and administrators in Activity.',
  )
  @ApiDataResponse(HttpStatus.OK, FeedFiltersDoc, 'The choices.')
  filters(): Promise<FeedFilters> {
    return this.lists.filters();
  }

  // ─── Posts and reels ───────────────────────────────────────────────────────────────────

  @Get('content')
  @view(
    'Posts or reels',
    'Newest first, 8 a page by default. Tabs: all, reported (any reports), hidden, removed; `counts` gives each tab with the same search and filters. q matches the text, the author’s full name or the number. `stats` are over every post (or reel).',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedContentPageDoc, 'The page.')
  content(@Query() query: ContentQueryDto): Promise<ContentPage> {
    return this.lists.content(query);
  }

  @Get('content/:id')
  @ID
  @view(
    'A post or reel',
    'With its reports (never who sent them), decision and history. With `kind`, a reel asked for as a post is not found.',
    E.notFound,
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedContentDoc, 'The post or reel.')
  contentItem(
    @Param('id') id: string,
    @Query() query: ContentDetailQueryDto,
  ): Promise<ContentView> {
    return this.items.content(id, query.kind);
  }

  @Post('content/:id/decision')
  @ID
  @change(
    'feed.act',
    'Decide on a reported post or reel',
    'Remove, remove and pause posting for 7 days, hide, or dismiss the reports. Emails the administrator a code and returns `{ challenge }`; confirm it to carry out the decision. Posts always tell the author; reels follow `tellAuthor`. The people who reported it hear the outcome, never who decided.',
    E.notFound,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeWrapDoc, 'The code was sent.')
  contentDecision(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: FeedDecisionDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: FeedChallengeView }> {
    return this.actions.decide(admin, 'posts', id, body, requestContext(request));
  }

  @Post('content/:id/:action')
  @ApiParam({ name: 'id', example: EXAMPLE_ID })
  @ApiParam({
    name: 'action',
    enum: ['hide', 'unhide', 'remove', 'restore', 'comments-off', 'comments-on'],
  })
  @change(
    'feed.act',
    'Change a post or reel',
    'hide (live → hidden, author told), unhide, remove (live → removed: emails a code and returns `{ challenge }`), restore (removed → live), comments-off and comments-on. A reason is needed except for comments. Hiding or removing ends open reports and tells the people who sent them.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done, or `{ challenge }` for remove.')
  contentAction(
    @CurrentAdministrator() admin: Admin,
    @Param() params: ContentActionParams,
    @Body() body: FeedOptionalReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResponse> {
    return this.actions.content(
      admin,
      params.id,
      actionOf(params.action),
      body.reason ?? '',
      requestContext(request),
    );
  }

  // ─── Comments ──────────────────────────────────────────────────────────────────────────

  @Get('comments')
  @view(
    'Comments',
    'Newest first. Tabs: all, reported (any reports), removed. `where` keeps comments on posts or reels. q matches the text, the author’s full name or the number.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedCommentPageDoc, 'The page.')
  comments(@Query() query: CommentsQueryDto): Promise<CommentPage> {
    return this.lists.comments(query);
  }

  @Get('comments/:id')
  @ID
  @view('A comment', 'With its reports, decision and history.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, FeedCommentDoc, 'The comment.')
  comment(@Param('id') id: string): Promise<CommentView> {
    return this.items.comment(id);
  }

  @Post('comments/:id/decision')
  @ID
  @change(
    'feed.act',
    'Decide on a reported comment',
    'Remove, remove and pause posting for 7 days, or dismiss. Emails a code and returns `{ challenge }`.',
    E.notFound,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeWrapDoc, 'The code was sent.')
  commentDecision(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: FeedDecisionDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: FeedChallengeView }> {
    return this.actions.decide(admin, 'comments', id, body, requestContext(request));
  }

  @Post('comments/:id/:action')
  @ApiParam({ name: 'id', example: EXAMPLE_ID })
  @ApiParam({ name: 'action', enum: ['remove', 'restore', 'dismiss'] })
  @change(
    'feed.act',
    'Change a comment',
    'remove (emails a code and returns `{ challenge }`), restore, or dismiss the reports. Each needs a reason.',
    E.notFound,
    E.invalidState,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done, or `{ challenge }` for remove.')
  commentAction(
    @CurrentAdministrator() admin: Admin,
    @Param() params: CommentActionParams,
    @Body() body: FeedOptionalReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResponse> {
    return this.actions.comment(
      admin,
      params.id,
      params.action,
      body.reason ?? '',
      requestContext(request),
    );
  }

  // ─── Photos ────────────────────────────────────────────────────────────────────────────

  @Get('photos')
  @view(
    'Photos',
    'Newest first. Tabs: all, reported (any reports), noDescription (not removed, no description), removed. q matches the file name, the author’s full name or the number.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedPhotoPageDoc, 'The page.')
  photos(@Query() query: PhotosQueryDto): Promise<PhotoPage> {
    return this.lists.photos(query);
  }

  @Get('photos/:id')
  @ID
  @view('A photo', 'With its reports, decision and history.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, FeedPhotoDoc, 'The photo.')
  photo(@Param('id') id: string): Promise<PhotoView> {
    return this.items.photo(id);
  }

  @Post('photos/:id/decision')
  @ID
  @change(
    'feed.act',
    'Decide on a reported photo',
    'Remove or dismiss. Emails a code and returns `{ challenge }`.',
    E.notFound,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeWrapDoc, 'The code was sent.')
  photoDecision(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: FeedDecisionDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: FeedChallengeView }> {
    return this.actions.decide(admin, 'photos', id, body, requestContext(request));
  }

  @Post('photos/:id/:action')
  @ApiParam({ name: 'id', example: EXAMPLE_ID })
  @ApiParam({ name: 'action', enum: ['remove', 'restore', 'dismiss', 'ask-description'] })
  @change(
    'feed.act',
    'Change a photo',
    'remove (author told by email), restore, dismiss the reports, or ask-description (the author is asked in a notification to describe it for screen readers). A reason is needed except for ask-description.',
    E.notFound,
    E.invalidState,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done.')
  photoAction(
    @CurrentAdministrator() admin: Admin,
    @Param() params: PhotoActionParams,
    @Body() body: FeedOptionalReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResult> {
    return this.actions.photo(
      admin,
      params.id,
      actionOf(params.action),
      body.reason ?? '',
      requestContext(request),
    );
  }

  // ─── Profile collections ───────────────────────────────────────────────────────────────

  @Get('collections')
  @view(
    'Profile collections',
    'Newest first, 8 a page by default. Collections show on profiles at once; nothing is approved first. Tabs: all, reported (any reports), removed; `counts` gives each tab with the same search. q matches the title, the owner’s full name or the number (COLLECTION-42). `stats` are over every collection.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedCollectionPageDoc, 'The page.')
  collectionList(@Query() query: CollectionsQueryDto): Promise<CollectionPage> {
    return this.collections.list(query);
  }

  @Get('collections/:id')
  @ID
  @view(
    'A profile collection',
    'With its owner, the posts and reels in it in the owner’s order (each opens at Feed › Posts or Reels), its reports (never who sent them) and history. Removed ones show here too.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, FeedCollectionDoc, 'The collection.')
  collection(@Param('id') id: string): Promise<CollectionView> {
    return this.collections.item(id);
  }

  @Post('collections/:id/:action')
  @ApiParam({ name: 'id', example: EXAMPLE_ID })
  @ApiParam({ name: 'action', enum: ['dismiss', 'rename', 'remove', 'restore'] })
  @change(
    'feed.act',
    'Change a profile collection',
    'Each needs a reason. dismiss: ends the open reports and it stays up. rename: gives it the neutral `title` (needed, up to 40 characters) and ends the open reports; the owner is told in the app while it is live. remove (live → removed): emails a code and returns `{ challenge }`; once confirmed nobody sees it, not even its owner, who is told by email and in the app. restore (removed → live): the owner is told in the app. The people who reported it hear the outcome, never who decided.',
    E.notFound,
    E.invalidState,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done, or `{ challenge }` for remove.')
  collectionAction(
    @CurrentAdministrator() admin: Admin,
    @Param() params: CollectionActionParams,
    @Body() body: CollectionChangeDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResponse> {
    return this.collections.act(
      admin,
      params.id,
      params.action,
      { reason: body.reason, title: body.title },
      requestContext(request),
    );
  }

  // ─── Stories ───────────────────────────────────────────────────────────────────────────

  @Get('stories')
  @view(
    'Stories',
    'Newest first, 8 a page by default. Stories show to the owner’s study partners at once for 24 hours; nothing is approved first. Stories that ran out stay while reports on them wait (up to 7 days), then they and their files are deleted. Tabs: all, reported (any reports), removed; `counts` gives each tab with the same search. q matches the story’s words, the owner’s full name or the number (STORY-12). `stats` are over every story held.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedStoryPageDoc, 'The page.')
  storyList(@Query() query: StoriesQueryDto): Promise<StoryPage> {
    return this.stories.list(query);
  }

  @Get('stories/:id')
  @ID
  @view(
    'A story',
    'With its owner, its photo or video (signed, short-lived links), how many partners opened it, its reports (never who sent them) and history. Removed and run-out ones show here too.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, FeedStoryDoc, 'The story.')
  story(@Param('id') id: string): Promise<StoryView> {
    return this.stories.item(id);
  }

  @Post('stories/:id/:action')
  @ApiParam({ name: 'id', example: EXAMPLE_ID })
  @ApiParam({ name: 'action', enum: ['dismiss', 'remove', 'restore'] })
  @change(
    'feed.act',
    'Change a story',
    'Each needs a reason. dismiss: ends the open reports and it stays up. remove (live → removed): emails a code and returns `{ challenge }`; once confirmed nobody sees it, not even its owner, who is told by email and in the app. restore (removed → live, only before it runs out): the owner is told in the app. The people who reported it hear the outcome, never who decided.',
    E.notFound,
    E.invalidState,
    E.alreadyDecided,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done, or `{ challenge }` for remove.')
  storyAction(
    @CurrentAdministrator() admin: Admin,
    @Param() params: StoryActionParams,
    @Body() body: FeedReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResponse> {
    return this.stories.act(admin, params.id, params.action, body.reason, requestContext(request));
  }

  // ─── Posting access ────────────────────────────────────────────────────────────────────

  @Get('posting-access')
  @view(
    'Paused candidates',
    'Tabs: paused (ending soonest first) and ended (ran to their end or restored early). `exam` is the candidate’s main exam; `ends` keeps pauses ending, or that ended, within 7 or 30 days. q matches the name or email.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedAccessPageDoc, 'The page.')
  postingAccess(@Query() query: AccessQueryDto): Promise<AccessPage> {
    return this.lists.access(query);
  }

  @Post('posting-access')
  @change(
    'feed.posting_access',
    'Pause someone’s posting',
    'For 3, 7, 14 or 30 days from now; a pause they are already on gets the new end. They can still read, like and save. Emails a code and returns `{ challenge }`; once confirmed they are told by email and in the app.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeWrapDoc, 'The code was sent.')
  pause(
    @CurrentAdministrator() admin: Admin,
    @Body() body: PausePostingDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: FeedChallengeView }> {
    return this.access.pause(admin, body, requestContext(request));
  }

  @Post('posting-access/:id/end-date')
  @ID
  @change(
    'feed.posting_access',
    'Change when a pause ends',
    'A date after today and within a year. Emails a code and returns `{ challenge }`.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeWrapDoc, 'The code was sent.')
  changeEnd(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: ChangePauseEndDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: FeedChallengeView }> {
    return this.access.changeEnd(admin, id, body, requestContext(request));
  }

  @Post('posting-access/:id/restore')
  @ID
  @change(
    'feed.posting_access',
    'Restore posting early',
    'Ends the pause now. They are told by email and in the app.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done.')
  restoreAccess(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: FeedReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResult> {
    return this.access.restore(admin, id, body.reason, requestContext(request));
  }

  // ─── Activity ──────────────────────────────────────────────────────────────────────────

  @Get('activity')
  @view(
    'Activity',
    'Every Feed action, newest first, kept 12 months. Pauses that ran to their end show as "Pause ended" by StudiPod. `when` is week (default), month or year. q matches the administrator, the item or the person.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, FeedActivityPageDoc, 'The page.')
  activity(@Query() query: ActivityQueryDto): Promise<ActivityPage> {
    return this.lists.activity(query);
  }

  // ─── Codes ─────────────────────────────────────────────────────────────────────────────

  @Post('challenges/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ID
  @RequirePermissions('feed.view')
  @ApiOperation({
    summary: 'Confirm with the code',
    description:
      'Carries out the removal (of a post, reel, comment, collection or story), decision, pause or new end date the code was sent for, if the administrator still holds the permission it needs. Only the administrator who asked can confirm. Too many wrong codes lock them out. Audited.',
  })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.notFound,
    E.invalidState,
    E.alreadyDecided,
    E.notAllowed,
    ...CODE_ERRORS,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChangeDoc, 'Done.')
  confirm(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: FeedCodeDto,
    @Req() request: FastifyRequest,
  ): Promise<FeedChangeResult> {
    return this.codes.confirm(admin, id, body.code, requestContext(request));
  }

  @Post('challenges/:id/resend')
  @HttpCode(HttpStatus.OK)
  @ID
  @RequirePermissions('feed.view')
  @ApiOperation({
    summary: 'Send the code again',
    description: 'After a minute, at most 3 times.',
  })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.resendTooSoon,
    E.challengeExpired,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.OK, FeedChallengeDoc, 'A new code was sent.')
  resend(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
  ): Promise<FeedChallengeView> {
    return this.codes.resend(admin, id);
  }
}
