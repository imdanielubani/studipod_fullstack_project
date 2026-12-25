import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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
import {
  CreateResourceDto,
  PageQueryDto,
  ReasonDto,
  StartResourceUploadDto,
  UpdateResourceDto,
} from '../../resources/dto/resource-fields.dto';
import {
  ResourceDownloadDoc,
  ResourceOptionsDoc,
  ResourceUploadDoc,
} from '../../resources/dto/resource.responses';
import type {
  ResourceDownloadView,
  ResourceOptionsView,
} from '../../resources/resource-records.service';
import type { ResourceUploadView } from '../../resources/resource-uploads.service';
import { RESOURCE_RULES as RULES } from '../../resources/resources.constants';
import { ADMIN_RESOURCES_DOC_ERRORS as E } from './admin-resources.docs';
import {
  AdminResourcesService,
  type AdminDownloaderPage,
  type AdminResourceDetail,
  type AdminResourcePage,
} from './admin-resources.service';
import { AdminResolveResourceReportDto, AdminResourcesQueryDto } from './dto/admin-resources.dto';
import {
  AdminDownloaderPageDoc,
  AdminResourceDetailDoc,
  AdminResourcePageDoc,
  AdminResourcesSummaryDoc,
} from './dto/admin-resources.responses';

type Admin = AuthenticatedAdministrator;
const ID = ApiParam({ name: 'id', format: 'uuid', description: 'A resource.' });
const UUID = new ParseUUIDPipe();
const MB = 1024 * 1024;

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('resources.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('resources.view', 'resources.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation, ...errors),
  );

/**
 * Content › Resource library: every resource from the StudiPod team and from candidates,
 * downloads and who downloaded, reports (Reported resources), and adding, editing, removing
 * and restoring. Reading needs resources.view; changes need resources.manage and are audited.
 */
@ApiTags('Admin resources')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/resources', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminResourcesController {
  constructor(private readonly resources: AdminResourcesService) {}

  @Get()
  @view(
    'Resource library',
    `Every resource, ${RULES.pageSize} a page, with the counts for the status tabs (all, live, removed, reported: an open report). Filter by exam, category, type, source (admin: StudiPod team; user: candidates), status, title or description words and the uploader’s name or email; sort by newest or most downloaded.`,
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AdminResourcePageDoc, 'A page of resources.')
  list(@Query() query: AdminResourcesQueryDto): Promise<AdminResourcePage> {
    return this.resources.list(query);
  }

  @Get('summary')
  @view('Open reports', 'How many reports about resources are still open, for the sidebar badge.')
  @ApiDataResponse(HttpStatus.OK, AdminResourcesSummaryDoc, 'The count.')
  summary(): Promise<{ openReports: number }> {
    return this.resources.summary();
  }

  @Get('options')
  @view(
    'Exams and categories',
    'Every exam (live or hidden, with its syllabus subjects) and category a resource can be for.',
  )
  @ApiDataResponse(HttpStatus.OK, ResourceOptionsDoc, 'The options.')
  options(): Promise<ResourceOptionsView> {
    return this.resources.options();
  }

  @Post('uploads')
  @change(
    'Start uploading a file',
    `Step 1 of adding a StudiPod team resource: a presigned \`PUT\` link to the private bucket for a PDF, Word or PowerPoint file of up to ${RULES.maxBytes / MB} MB (as for candidates).`,
    E.fileTooLarge,
    E.fileUnsupported,
    E.tooManyUploads,
    E.filesUnavailable,
  )
  @ApiDataResponse(HttpStatus.CREATED, ResourceUploadDoc, 'Where to send the file.')
  startUpload(
    @CurrentAdministrator() admin: Admin,
    @Body() body: StartResourceUploadDto,
  ): Promise<ResourceUploadView> {
    return this.resources.startUpload(admin, body);
  }

  @Post()
  @change(
    'Add a StudiPod team resource',
    'Step 2, after the PUT: the file is checked (a file that fails is deleted) and the resource is added as "StudiPod team" for an exam or a whole category (hidden exams allowed). Candidates whose My exams include the exam, or any exam in the category, are told (in-app, and push or email by their Resources settings) by the worker. Audited.',
    E.uploadNotFound,
    E.fileTooLarge,
    E.fileUnsupported,
    E.filesUnavailable,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminResourceDetailDoc, 'The resource.')
  create(
    @CurrentAdministrator() admin: Admin,
    @Body() body: CreateResourceDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminResourceDetail> {
    return this.resources.create(admin, body, requestContext(request));
  }

  @Get(':id')
  @ID
  @view(
    'A resource',
    'File details, total downloads and unique downloaders, the uploader (or StudiPod team), removal and every report with its reporter.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminResourceDetailDoc, 'The resource.')
  detail(@Param('id', UUID) id: string): Promise<AdminResourceDetail> {
    return this.resources.detail(id);
  }

  @Get(':id/downloaders')
  @ID
  @view(
    'Who downloaded it',
    'Each candidate who downloaded it, with how often and when, latest first.',
    E.validation,
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminDownloaderPageDoc, 'A page of downloaders.')
  downloaders(
    @Param('id', UUID) id: string,
    @Query() query: PageQueryDto,
  ): Promise<AdminDownloaderPage> {
    return this.resources.downloaders(id, query.page, query.pageSize);
  }

  @Patch(':id')
  @ID
  @change('Edit a resource', 'Changes its title or description. Audited.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminResourceDetailDoc, 'The resource.')
  update(
    @CurrentAdministrator() admin: Admin,
    @Param('id', UUID) id: string,
    @Body() body: UpdateResourceDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminResourceDetail> {
    return this.resources.update(admin, id, body, requestContext(request));
  }

  @Post(':id/remove')
  @ID
  @HttpCode(HttpStatus.OK)
  @change(
    'Remove a resource',
    'Hides it from candidates; the person who added it still sees it, marked removed, and can’t download it. The file is kept so it can be restored. Audited with the reason.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, AdminResourceDetailDoc, 'The resource.')
  remove(
    @CurrentAdministrator() admin: Admin,
    @Param('id', UUID) id: string,
    @Body() body: ReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminResourceDetail> {
    return this.resources.remove(admin, id, body.reason, requestContext(request));
  }

  @Post(':id/restore')
  @ID
  @HttpCode(HttpStatus.OK)
  @change(
    'Restore a resource',
    'Shows a removed resource to candidates again. Audited with the reason.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, AdminResourceDetailDoc, 'The resource.')
  restore(
    @CurrentAdministrator() admin: Admin,
    @Param('id', UUID) id: string,
    @Body() body: ReasonDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminResourceDetail> {
    return this.resources.restore(admin, id, body.reason, requestContext(request));
  }

  @Post(':id/download')
  @ID
  @HttpCode(HttpStatus.OK)
  @view(
    'Download a resource',
    `A signed link, valid for ${RULES.downloadLinkSeconds / 60} minutes, that saves the file (also when removed). Not counted as a candidate download.`,
    E.notFound,
    E.filesUnavailable,
  )
  @ApiDataResponse(HttpStatus.OK, ResourceDownloadDoc, 'The download link.')
  download(@Param('id', UUID) id: string): Promise<ResourceDownloadView> {
    return this.resources.download(id);
  }

  @Post(':id/reports/:reportId/resolve')
  @ID
  @ApiParam({ name: 'reportId', format: 'uuid', description: 'A report about this resource.' })
  @HttpCode(HttpStatus.OK)
  @change(
    'Resolve a report',
    'Closes an open report with a note of what was done (remove the resource separately if needed). Audited.',
    E.notFound,
    E.alreadyResolved,
  )
  @ApiDataResponse(HttpStatus.OK, AdminResourceDetailDoc, 'The resource.')
  resolveReport(
    @CurrentAdministrator() admin: Admin,
    @Param('id', UUID) id: string,
    @Param('reportId', UUID) reportId: string,
    @Body() body: AdminResolveResourceReportDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminResourceDetail> {
    return this.resources.resolveReport(admin, id, reportId, body.note, requestContext(request));
  }
}
