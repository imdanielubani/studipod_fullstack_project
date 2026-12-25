import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import { ConfirmCodeDto } from '../admin/team/dto/admin-team.dto';
import type { AuthenticatedAdministrator } from '../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../authentication/admin/guards/admin-auth.guard';
import { AdminLegalService } from './admin-legal.service';
import {
  LegalVersionsQueryDto,
  PublishLegalDto,
  RestoreLegalVersionDto,
  SaveLegalDraftDto,
} from './dto/legal.dto';
import {
  AdminLegalDetailDoc,
  AdminLegalSummaryDoc,
  LegalChallengeDoc,
  LegalVersionDetailDoc,
  LegalVersionPageDoc,
} from './dto/legal.responses';
import type { LegalChallengeView } from './legal-challenges.service';
import { LEGAL_KEYS, LEGAL_RULES as RULES } from './legal.constants';
import { LEGAL_DOC_ERRORS as E } from './legal.docs';
import type {
  AdminLegalDetailView,
  AdminLegalSummaryView,
  LegalVersionDetailView,
  LegalVersionPage,
} from './legal-views';

type Admin = AuthenticatedAdministrator;
const KEY = ApiParam({ name: 'key', enum: LEGAL_KEYS, example: 'terms' });
const VERSION = ApiParam({ name: 'version', example: 2 });
const CHALLENGE = ApiParam({
  name: 'challengeId',
  example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
});

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('legal.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('legal.view', 'legal.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/**
 * Sidebar › Admin & Security › Legal documents: the Terms of service, Privacy policy and
 * other policies candidates read. Reading needs legal.view; drafts, publishing (with an
 * emailed code) and restoring need legal.manage.
 */
@ApiTags('Admin legal documents')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/legal', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminLegalController {
  constructor(private readonly legal: AdminLegalService) {}

  @Get()
  @view(
    'List legal documents',
    'Each document with its status (published, or a draft with unpublished changes), the published version and who last edited it.',
  )
  @ApiDataListResponse(HttpStatus.OK, AdminLegalSummaryDoc, 'The documents.')
  list(): Promise<AdminLegalSummaryView[]> {
    return this.legal.list();
  }

  @Get(':key')
  @KEY
  @view('Get a legal document', 'The current draft and the published version.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminLegalDetailDoc, 'The document.')
  get(@Param('key') key: string): Promise<AdminLegalDetailView> {
    return this.legal.get(key);
  }

  @Put(':key/draft')
  @KEY
  @change(
    'Save the draft',
    'Candidates keep reading the published version until the draft is published. Send the revision you started from; a newer one means someone else saved (409).',
    E.validation,
    E.notFound,
    E.draftChanged,
    E.tooLarge,
  )
  @ApiDataResponse(HttpStatus.OK, AdminLegalDetailDoc, 'The saved document.')
  saveDraft(
    @Param('key') key: string,
    @Body() body: SaveLegalDraftDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminLegalDetailView> {
    return this.legal.saveDraft(admin, key, body, requestContext(request));
  }

  @Post(':key/publish')
  @KEY
  @HttpCode(HttpStatus.OK)
  @change(
    'Start publishing the draft',
    'Emails you a 6-digit code (10 minutes). Confirm it to publish the draft as the next version. Terms and Privacy may also tell every candidate.',
    E.validation,
    E.notFound,
    E.draftChanged,
    E.nothingToPublish,
    E.cannotNotify,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.OK, LegalChallengeDoc, 'The code was emailed.')
  publish(
    @Param('key') key: string,
    @Body() body: PublishLegalDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<LegalChallengeView> {
    return this.legal.startPublish(admin, key, body, requestContext(request));
  }

  @Post('challenges/:challengeId/confirm')
  @CHALLENGE
  @HttpCode(HttpStatus.OK)
  @change(
    'Confirm publishing with the emailed code',
    'Checks the code (10 minutes, 5 tries), then publishes the draft it was started for, unless someone changed the draft since. After the last wrong code you are signed out everywhere and locked for 15 minutes.',
    E.validation,
    E.codeIncorrect,
    E.codeExpired,
    E.challengeExpired,
    E.accountLocked,
    E.notFound,
    E.draftChanged,
    E.nothingToPublish,
  )
  @ApiDataResponse(HttpStatus.OK, AdminLegalDetailDoc, 'Published.')
  confirm(
    @Param('challengeId') challengeId: string,
    @Body() body: ConfirmCodeDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminLegalDetailView> {
    return this.legal.confirmPublish(admin, challengeId, body.code, requestContext(request));
  }

  @Post('challenges/:challengeId/resend')
  @CHALLENGE
  @HttpCode(HttpStatus.OK)
  @change(
    'Email a new code',
    'After a minute, at most 3 times. The earlier code stops working.',
    E.resendTooSoon,
    E.challengeExpired,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.OK, LegalChallengeDoc, 'A new code was sent.')
  resend(
    @Param('challengeId') challengeId: string,
    @CurrentAdministrator() admin: Admin,
  ): Promise<LegalChallengeView> {
    return this.legal.resendCode(admin, challengeId);
  }

  @Get(':key/versions')
  @KEY
  @view('List published versions', 'Newest first.', E.validation, E.notFound)
  @ApiDataResponse(HttpStatus.OK, LegalVersionPageDoc, 'A page of versions.')
  versions(
    @Param('key') key: string,
    @Query() query: LegalVersionsQueryDto,
  ): Promise<LegalVersionPage> {
    return this.legal.versions(key, query.page ?? 1, query.pageSize ?? RULES.pageSize);
  }

  @Get(':key/versions/:version')
  @KEY
  @VERSION
  @view('Read a published version', 'Its text as candidates read it.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, LegalVersionDetailDoc, 'The version.')
  version(
    @Param('key') key: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<LegalVersionDetailView> {
    return this.legal.version(key, version);
  }

  @Post(':key/versions/:version/restore')
  @KEY
  @VERSION
  @HttpCode(HttpStatus.OK)
  @change(
    'Restore a version into the draft',
    'Replaces the draft with this version’s title and text. Candidates see it only once the draft is published.',
    E.validation,
    E.notFound,
    E.draftChanged,
  )
  @ApiDataResponse(HttpStatus.OK, AdminLegalDetailDoc, 'The document with the restored draft.')
  restore(
    @Param('key') key: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() body: RestoreLegalVersionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AdminLegalDetailView> {
    return this.legal.restore(admin, key, version, body.revision, requestContext(request));
  }
}
