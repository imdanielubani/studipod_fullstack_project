import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../authentication/admin/guards/admin-auth.guard';
import { AdminHelpArticlesService } from './admin-help-articles.service';
import { AdminHelpTopicsService } from './admin-help-topics.service';
import { HelpFeedbackService, type AdminHelpFeedbackView } from './help-feedback.service';
import {
  CreateHelpArticleDto,
  CreateHelpTopicDto,
  HelpFeedbackQueryDto,
  HelpRevisionDto,
  HelpVersionsQueryDto,
  ReorderDto,
  SaveHelpDraftDto,
  UpdateHelpArticleDto,
  UpdateHelpTopicDto,
} from './dto/help.dto';
import {
  AdminHelpArticleDetailDoc,
  AdminHelpFeedbackDoc,
  AdminHelpArticleSummaryDoc,
  AdminHelpOverviewDoc,
  AdminHelpTopicDoc,
  HelpVersionDetailDoc,
  HelpVersionPageDoc,
} from './dto/help.responses';
import { HELP_RULES as RULES } from './help.constants';
import { HELP_DOC_ERRORS as E } from './help.docs';
import type {
  AdminArticleDetailView,
  AdminArticleSummaryView,
  AdminHelpOverviewView,
  AdminTopicView,
  HelpVersionDetailView,
  HelpVersionPage,
} from './help-views';

type Admin = AuthenticatedAdministrator;
const ID = ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' });
const VERSION = ApiParam({ name: 'version', example: 2 });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('help.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('help.view', 'help.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/**
 * Sidebar › Support › Help centre: the topics and articles candidates read in Help &
 * support. Reading needs help.view; every change needs help.manage. Articles are edited as
 * drafts; publishing makes the draft what candidates read, at once.
 */
@ApiTags('Admin help centre')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/help', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminHelpController {
  constructor(
    private readonly topics: AdminHelpTopicsService,
    private readonly articles: AdminHelpArticlesService,
    private readonly answers: HelpFeedbackService,
  ) {}

  @Get()
  @view(
    'List topics and articles',
    'Every topic in order with its articles in order: status, published version and date, who edited the draft last.',
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpOverviewDoc, 'The Help centre.')
  overview(): Promise<AdminHelpOverviewView> {
    return this.topics.overview();
  }

  // -------------------------------------------------------------------------------------
  // Topics
  // -------------------------------------------------------------------------------------

  @Post('topics')
  @change(
    'Add a topic',
    'Added at the end. Candidates see it once it has a published article.',
    E.validation,
    E.keyTaken,
    E.tooMany,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminHelpTopicDoc, 'The topic.')
  createTopic(
    @Body() body: CreateHelpTopicDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminTopicView> {
    return this.topics.create(admin, body, requestContext(request));
  }

  @Put('topics/order')
  @change(
    'Reorder the topics',
    'Send every topic id in the new order.',
    E.validation,
    E.orderMismatch,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpOverviewDoc, 'The Help centre in its new order.')
  reorderTopics(
    @Body() body: ReorderDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminHelpOverviewView> {
    return this.topics.reorder(admin, body.ids, requestContext(request));
  }

  @Patch('topics/:id')
  @ID
  @change(
    'Change a topic',
    'Title, description, icon, or whether candidates see it (hiding a topic hides its articles).',
    E.validation,
    E.topicNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpTopicDoc, 'The topic.')
  updateTopic(
    @Param('id') id: string,
    @Body() body: UpdateHelpTopicDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminTopicView> {
    return this.topics.update(admin, id, body, requestContext(request));
  }

  @Delete('topics/:id')
  @ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @change(
    'Delete an empty topic',
    'Move or delete its articles first.',
    E.topicNotFound,
    E.topicNotEmpty,
  )
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteTopic(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.topics.remove(admin, id, requestContext(request));
  }

  @Put('topics/:id/articles/order')
  @ID
  @change(
    'Reorder a topic’s articles',
    'Send every article id of the topic in the new order.',
    E.validation,
    E.topicNotFound,
    E.orderMismatch,
  )
  @ApiDataListResponse(HttpStatus.OK, AdminHelpArticleSummaryDoc, 'The articles in order.')
  reorderArticles(
    @Param('id') id: string,
    @Body() body: ReorderDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleSummaryView[]> {
    return this.articles.reorder(admin, id, body.ids, requestContext(request));
  }

  // -------------------------------------------------------------------------------------
  // Articles
  // -------------------------------------------------------------------------------------

  @Post('articles')
  @change(
    'Add an article',
    'Starts as a draft at the end of its topic. Candidates see it once it is published.',
    E.validation,
    E.topicNotFound,
    E.slugTaken,
    E.tooLarge,
    E.tooMany,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminHelpArticleDetailDoc, 'The article.')
  createArticle(
    @Body() body: CreateHelpArticleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.create(admin, body, requestContext(request));
  }

  @Get('articles/:id')
  @ID
  @view('Get an article', 'The draft and what candidates read.', E.articleNotFound)
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'The article.')
  article(@Param('id') id: string): Promise<AdminArticleDetailView> {
    return this.articles.get(id);
  }

  @Patch('articles/:id')
  @ID
  @change(
    'Change an article’s settings',
    'Topic (moved to the end), address, listed on the Help page, related articles. These apply at once.',
    E.validation,
    E.articleNotFound,
    E.topicNotFound,
    E.slugTaken,
    E.unknownRelated,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'The article.')
  updateArticle(
    @Param('id') id: string,
    @Body() body: UpdateHelpArticleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.update(admin, id, body, requestContext(request));
  }

  @Delete('articles/:id')
  @ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @change(
    'Delete an article',
    'Candidates stop seeing it at once; its history goes too.',
    E.articleNotFound,
  )
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteArticle(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.articles.remove(admin, id, requestContext(request));
  }

  @Put('articles/:id/draft')
  @ID
  @change(
    'Save the draft',
    'Candidates keep reading the published text until the draft is published. Send the revision you started from; a newer one means someone else saved (409).',
    E.validation,
    E.articleNotFound,
    E.draftChanged,
    E.tooLarge,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'The saved article.')
  saveDraft(
    @Param('id') id: string,
    @Body() body: SaveHelpDraftDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.saveDraft(admin, id, body, requestContext(request));
  }

  @Post('articles/:id/publish')
  @ID
  @HttpCode(HttpStatus.OK)
  @change(
    'Publish the draft',
    'Candidates read the draft from now on, as the next version.',
    E.validation,
    E.articleNotFound,
    E.draftChanged,
    E.nothingToPublish,
    E.incomplete,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'Published.')
  publish(
    @Param('id') id: string,
    @Body() body: HelpRevisionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.publish(admin, id, body.revision, requestContext(request));
  }

  @Post('articles/:id/unpublish')
  @ID
  @HttpCode(HttpStatus.OK)
  @change(
    'Unpublish the article',
    'Candidates stop seeing it at once. The draft and history stay; publish again to bring it back.',
    E.articleNotFound,
    E.notPublished,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'Unpublished.')
  unpublish(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.unpublish(admin, id, requestContext(request));
  }

  @Get('articles/:id/feedback')
  @ID
  @view(
    'What candidates answered',
    'Counts of "Was this helpful?" answers and the comments left with a "No", newest first.',
    E.validation,
    E.articleNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpFeedbackDoc, 'The answers.')
  feedback(
    @Param('id') id: string,
    @Query() query: HelpFeedbackQueryDto,
  ): Promise<AdminHelpFeedbackView> {
    return this.answers.forAdmin(id, query.page ?? 1, query.pageSize ?? RULES.feedbackPageSize);
  }

  @Get('articles/:id/versions')
  @ID
  @view('List published versions', 'Newest first.', E.validation, E.articleNotFound)
  @ApiDataResponse(HttpStatus.OK, HelpVersionPageDoc, 'A page of versions.')
  versions(
    @Param('id') id: string,
    @Query() query: HelpVersionsQueryDto,
  ): Promise<HelpVersionPage> {
    return this.articles.versions(id, query.page ?? 1, query.pageSize ?? RULES.pageSize);
  }

  @Get('articles/:id/versions/:version')
  @ID
  @VERSION
  @view('Read a published version', 'Its title, summary and text.', E.articleNotFound)
  @ApiDataResponse(HttpStatus.OK, HelpVersionDetailDoc, 'The version.')
  version(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<HelpVersionDetailView> {
    return this.articles.version(id, version);
  }

  @Post('articles/:id/versions/:version/restore')
  @ID
  @VERSION
  @HttpCode(HttpStatus.OK)
  @change(
    'Restore a version into the draft',
    'Replaces the draft with this version. Candidates see it only once the draft is published.',
    E.validation,
    E.articleNotFound,
    E.draftChanged,
  )
  @ApiDataResponse(HttpStatus.OK, AdminHelpArticleDetailDoc, 'The article with the restored draft.')
  restore(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() body: HelpRevisionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminArticleDetailView> {
    return this.articles.restore(admin, id, version, body.revision, requestContext(request));
  }
}
