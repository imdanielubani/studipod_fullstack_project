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
import {
  CreateResourceDto,
  PageQueryDto,
  StartResourceUploadDto,
  UpdateResourceDto,
} from '../../modules/resources/dto/resource-fields.dto';
import {
  ResourceDownloadDoc,
  ResourceUploadDoc,
} from '../../modules/resources/dto/resource.responses';
import type { Page } from '../../modules/resources/resource-library';
import type {
  ResourceDownloadView,
  ResourceOptionsView,
} from '../../modules/resources/resource-records.service';
import type { ResourceUploadView } from '../../modules/resources/resource-uploads.service';
import { RESOURCE_RULES as RULES } from '../../modules/resources/resources.constants';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CandidateLibraryQueryDto, ReportResourceDto } from './dto/resources.dto';
import {
  CandidateResourceDoc,
  CandidateResourceOptionsDoc,
  CandidateResourcePageDoc,
} from './dto/resources.responses';
import { RESOURCE_DOC_ERRORS as E } from './resources.docs';
import { ResourcesService, type CandidateResourceView } from './resources.service';

type Candidate = AuthenticatedCandidate;
const RESOURCE_ID = ApiParam({ name: 'id', format: 'uuid', description: 'A resource.' });
const UUID = new ParseUUIDPipe();
const MB = 1024 * 1024;

/**
 * Webapp Resource library: study documents (PDF, Word, PowerPoint) for an exam or a whole
 * exam category, from the StudiPod team and from candidates. Every signed-in candidate sees
 * every live resource at once (no approval). Files are private and reached only through
 * short-lived signed links. Every route needs the candidate access token.
 */
@ApiTags('Resources')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'resources', version: '1' })
@UseGuards(CandidateAuthGuard)
export class ResourcesController {
  constructor(private readonly resources: ResourcesService) {}

  @Get()
  @ApiOperation({
    summary: 'Resource library',
    description: `Every live resource, ${RULES.pageSize} a page (\`pageSize\` up to ${RULES.maxPageSize}). Filter by exam (also shows resources for its whole category), category (also shows resources for its exams), type (pdf, word, powerpoint), source (studipod or community) and \`myExams\` (the candidate’s My exams); search the title and description; sort by newest or most downloaded.`,
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResourcePageDoc, 'A page of resources.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  list(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: CandidateLibraryQueryDto,
  ): Promise<Page<CandidateResourceView>> {
    return this.resources.list(candidate.id, query);
  }

  @Get('options')
  @ApiOperation({
    summary: 'Exams and categories',
    description:
      'The live exams (with their syllabus subjects) and the categories a resource can be for, for the filters and the upload form, and the candidate’s My exams.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResourceOptionsDoc, 'The options.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  options(
    @CurrentCandidate() candidate: Candidate,
  ): Promise<ResourceOptionsView & { myExamIds: string[] }> {
    return this.resources.options(candidate.id);
  }

  @Get('mine')
  @ApiOperation({
    summary: 'My uploads',
    description:
      'The resources the candidate added, newest first, including any StudiPod removed (status `removed`).',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResourcePageDoc, 'A page of their resources.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  mine(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: PageQueryDto,
  ): Promise<Page<CandidateResourceView>> {
    return this.resources.mine(candidate.id, query.page, query.pageSize);
  }

  @Post('uploads')
  @ApiOperation({
    summary: 'Start uploading a file',
    description: `Step 1 of adding a resource. Declare the file’s name (its extension decides the type: .pdf, .doc, .docx, .ppt or .pptx) and exact size (up to ${RULES.maxBytes / MB} MB); the answer is a presigned \`PUT\` link to the private bucket, valid for ${RULES.uploadLinkSeconds / 60} minutes and bound to that type and size. \`PUT\` the file to \`uploadUrl\` with \`Content-Type: <contentType>\` (the browser can show progress), then call POST /v1/resources with the upload id. Unfinished uploads are deleted after ${RULES.uploadLifetimeMs / 3_600_000} hours.`,
  })
  @ApiDataResponse(HttpStatus.CREATED, ResourceUploadDoc, 'Where to send the file.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.fileTooLarge,
    E.fileUnsupported,
    E.tooManyUploads,
    E.filesUnavailable,
    E.rateLimited,
  )
  startUpload(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: StartResourceUploadDto,
  ): Promise<ResourceUploadView> {
    return this.resources.startUpload(candidate.id, body);
  }

  @Post()
  @ApiOperation({
    summary: 'Add a resource',
    description:
      'Step 2, after the PUT finished: the stored file is checked from its first and last bytes (its size matches, and its contents really are the PDF, Word or PowerPoint file its name says; a file that fails is deleted), then the resource is created for an exam or a whole category and every candidate can see it at once. Administrators who can see resources are told in their bell.',
  })
  @ApiDataResponse(HttpStatus.CREATED, CandidateResourceDoc, 'The resource.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.uploadNotFound,
    E.fileTooLarge,
    E.fileUnsupported,
    E.filesUnavailable,
    E.rateLimited,
  )
  create(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateResourceDto,
  ): Promise<CandidateResourceView> {
    return this.resources.create(candidate.id, body);
  }

  @Get(':id')
  @RESOURCE_ID
  @ApiOperation({
    summary: 'A resource',
    description:
      'Its details, who added it (or the StudiPod team) and how often it was downloaded.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResourceDoc, 'The resource.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  detail(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<CandidateResourceView> {
    return this.resources.detail(candidate.id, id);
  }

  @Patch(':id')
  @RESOURCE_ID
  @ApiOperation({
    summary: 'Edit my resource',
    description: 'Changes the title or description of a resource the candidate added.',
  })
  @ApiDataResponse(HttpStatus.OK, CandidateResourceDoc, 'The resource.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.notOwner, E.rateLimited)
  update(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: UpdateResourceDto,
  ): Promise<CandidateResourceView> {
    return this.resources.update(candidate.id, id, body);
  }

  @Delete(':id')
  @RESOURCE_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my resource',
    description: 'Deletes a resource the candidate added, with its file. It can’t be undone.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.notOwner, E.rateLimited)
  async remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.resources.remove(candidate.id, id);
  }

  @Post(':id/download')
  @RESOURCE_ID
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Download a resource',
    description: `Records the download (the total, and the candidate among the people who downloaded it) and returns a signed link, valid for ${RULES.downloadLinkSeconds / 60} minutes, that saves the file as "<title>.<extension>" (\`Content-Disposition: attachment\`). Navigate to it straight away so phones, tablets and laptops all save it; don't fetch it into memory.`,
  })
  @ApiDataResponse(HttpStatus.OK, ResourceDownloadDoc, 'The download link.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.removed, E.filesUnavailable, E.rateLimited)
  download(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<ResourceDownloadView> {
    return this.resources.download(candidate.id, id);
  }

  @Post(':id/report')
  @RESOURCE_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Report a resource',
    description:
      'Sends it to StudiPod’s review (spam, harassment, offensive or other; other needs `details`). Confidential: the person who added it never learns who reported it. One open report per candidate per resource. Administrators who can see resources are told in their bell.',
  })
  @ApiNoContentResponse({ description: 'Reported.' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.ownResource,
    E.alreadyReported,
    E.rateLimited,
  )
  async report(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: ReportResourceDto,
  ): Promise<void> {
    await this.resources.report(candidate.id, id, body);
  }
}
