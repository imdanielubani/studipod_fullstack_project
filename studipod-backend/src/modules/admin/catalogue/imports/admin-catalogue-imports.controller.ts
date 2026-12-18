import { Body, Controller, Get, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../../../common/swagger/api-docs';
import { requestContext } from '../../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../../authentication/admin/guards/admin-auth.guard';
import { ADMIN_CATALOGUE_DOC_ERRORS as E } from '../admin-catalogue.docs';
import {
  AdminCatalogueImportsService,
  IMPORT_HISTORY_LIMIT,
  IMPORT_HISTORY_MONTHS,
  type ImportView,
} from './admin-catalogue-imports.service';
import { IMPORT_LIMITS, megabytes } from './catalogue-import-rules';
import { AdminImportDoc, AdminRunImportDto } from './dto/admin-catalogue-import.dto';
import { ImportBodyPipe, type ImportBody } from './dto/import-body.pipe';

const IMPORT_FORBIDDEN = {
  ...E.forbidden,
  when: 'Missing exams.import (importing) or exams.view (history).',
  meta: { required: ['exams.import'] },
};
const CONFLICT = {
  status: HttpStatus.CONFLICT,
  code: 'CATALOGUE_IMPORT_CONFLICT',
  message:
    'The list changed while importing, so nothing was imported. Choose the file again to check it.',
  when: 'Someone changed the same list at the same moment. Nothing was saved; check the file again.',
};
const TOO_LARGE = {
  status: HttpStatus.PAYLOAD_TOO_LARGE,
  code: 'PAYLOAD_TOO_LARGE',
  message: 'The request is too large.',
  when: `The request body is larger than ${megabytes(IMPORT_LIMITS.bodyBytes)} (other routes allow 1 MB). Split the file.`,
};

/** Admin › Examinations › Import & export. Exporting is done in the dashboard from the catalogue lists. */
@ApiTags('Admin catalogue')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/catalogue/imports', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminCatalogueImportsController {
  constructor(private readonly imports: AdminCatalogueImportsService) {}

  @Get()
  @RequirePermissions('exams.view')
  @ApiOperation({ summary: 'List recent CSV imports' })
  @ApiDataListResponse(
    HttpStatus.OK,
    AdminImportDoc,
    `Imports of the last ${IMPORT_HISTORY_MONTHS} months, newest first (at most ${IMPORT_HISTORY_LIMIT}), each with its skipped rows.`,
  )
  @ApiErrorResponses(E.unauthenticated, IMPORT_FORBIDDEN, E.rateLimited)
  listImports(): Promise<ImportView[]> {
    return this.imports.list();
  }

  @Post()
  @StrictRateLimit()
  @RequirePermissions('exams.import')
  @ApiOperation({
    summary: 'Import a CSV file into a catalogue list',
    description: `Send every row of the file (header excluded) in the template’s column order: up to ${IMPORT_LIMITS.rows.toLocaleString('en-GB')} rows in a body of up to ${megabytes(IMPORT_LIMITS.bodyBytes)}, the only admin route allowed more than 1 MB. Each row is checked again on the server: new rows are added, changed rows updated (matched by name and country for exams, name for professions, code for languages), unchanged rows left alone and invalid or repeated rows skipped with a reason. All changes are saved together or not at all; nothing is ever deleted. New rows are added in batches and changed rows updated in batches inside one transaction. The import is kept in the history with its skipped rows, and audited.`,
  })
  @ApiBody({ type: AdminRunImportDto })
  @ApiDataResponse(
    HttpStatus.CREATED,
    AdminImportDoc,
    'Imported. The counts are what the server actually changed.',
  )
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    IMPORT_FORBIDDEN,
    CONFLICT,
    TOO_LARGE,
    E.rateLimited,
  )
  runImport(
    @Body(ImportBodyPipe) body: ImportBody,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() req: FastifyRequest,
  ): Promise<ImportView> {
    return this.imports.run(body, admin, requestContext(req));
  }
}
