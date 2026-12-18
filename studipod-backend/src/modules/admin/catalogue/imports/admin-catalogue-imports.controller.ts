import { Readable } from 'node:stream';
import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiException } from '../../../../common/exceptions/api.exception';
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
  type SkippedPageView,
} from './admin-catalogue-imports.service';
import { IMPORT_LIMITS, megabytes, SKIPPED_PAGE } from './catalogue-import-rules';
import {
  AdminImportDoc,
  AdminRunImportDto,
  AdminSkippedPageDoc,
  AdminSkippedPageQueryDto,
} from './dto/admin-catalogue-import.dto';
import { ImportBodyPipe, type ImportBody } from './dto/import-body.pipe';
import { attachment, skippedCsv, skippedFileName } from './skipped-rows-csv';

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
const NOT_FOUND = {
  status: HttpStatus.NOT_FOUND,
  code: 'CATALOGUE_IMPORT_NOT_FOUND',
  message: 'That import isn’t in the history any more.',
  when: `No import has this id, or it is older than the ${IMPORT_HISTORY_MONTHS} months the history keeps.`,
};
const BAD_ID = {
  ...E.validation,
  when: 'The id isn’t a UUID (`details[0].field` is `id`), or `page` or `pageSize` is out of range.',
};
const VIEW_FORBIDDEN = {
  ...E.forbidden,
  when: 'Missing exams.view.',
  meta: { required: ['exams.view'] },
};
const IMPORT_ID = ApiParam({
  name: 'id',
  format: 'uuid',
  example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
  description: 'An import from the history.',
});
/** A malformed id is a validation error in the usual envelope, naming the field. */
const UUID = new ParseUUIDPipe({
  exceptionFactory: () =>
    new ApiException({
      status: HttpStatus.BAD_REQUEST,
      code: 'VALIDATION_FAILED',
      message: 'Some fields are missing or invalid.',
      details: [{ field: 'id', issue: 'isUuid' }],
    }),
});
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
    `Imports of the last ${IMPORT_HISTORY_MONTHS} months, newest first (at most ${IMPORT_HISTORY_LIMIT}). Each says how many rows were skipped (\`skippedCount\`) but not which: read those from \`GET /{id}/skipped\`, so the list stays small however big the files were.`,
  )
  @ApiErrorResponses(E.unauthenticated, IMPORT_FORBIDDEN, E.rateLimited)
  listImports(): Promise<ImportView[]> {
    return this.imports.list();
  }

  @Get(':id/skipped')
  @RequirePermissions('exams.view')
  @IMPORT_ID
  @ApiOperation({
    summary: 'One page of an import’s skipped rows',
    description: `The rows the import skipped, in file order, with why. \`pageSize\` defaults to ${SKIPPED_PAGE.defaultSize} and can be up to ${SKIPPED_PAGE.maxSize}; a page past the end is empty. Only imports still in the history (${IMPORT_HISTORY_MONTHS} months).`,
  })
  @ApiDataResponse(HttpStatus.OK, AdminSkippedPageDoc, 'One page of skipped rows and the total.')
  @ApiErrorResponses(BAD_ID, E.unauthenticated, VIEW_FORBIDDEN, NOT_FOUND, E.rateLimited)
  skippedRows(
    @Param('id', UUID) id: string,
    @Query() query: AdminSkippedPageQueryDto,
  ): Promise<SkippedPageView> {
    return this.imports.skippedPage(
      id,
      query.page ?? 1,
      query.pageSize ?? SKIPPED_PAGE.defaultSize,
    );
  }

  @Get(':id/skipped/export')
  @RequirePermissions('exams.view')
  @IMPORT_ID
  @ApiOperation({
    summary: 'Download an import’s skipped rows as CSV',
    description:
      'Every skipped row as a CSV file named after the import (`<file>-skipped.csv`): `row`, the template columns, then `why_skipped`, with CRLF line endings. Fix the rows and import the file again. The file is streamed while the rows are read a chunk at a time, so 50,000 rows are never held in memory at once.',
  })
  @ApiProduces('text/csv')
  @ApiResponse({ status: HttpStatus.OK, description: 'A CSV file.', schema: { type: 'string' } })
  @ApiErrorResponses(BAD_ID, E.unauthenticated, VIEW_FORBIDDEN, NOT_FOUND, E.rateLimited)
  async exportSkippedRows(
    @Param('id', UUID) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { fileName, columns, rows } = await this.imports.skippedForExport(id);
    await reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', attachment(skippedFileName(fileName)))
      .header('Cache-Control', 'no-store')
      .send(Readable.from(skippedCsv(columns, rows)));
  }

  @Post()
  @StrictRateLimit()
  @RequirePermissions('exams.import')
  @ApiOperation({
    summary: 'Import a CSV file into a catalogue list',
    description: `Send every row of the file (header excluded) in the template’s column order: up to ${IMPORT_LIMITS.rows.toLocaleString('en-GB')} rows in a body of up to ${megabytes(IMPORT_LIMITS.bodyBytes)}, the only admin route allowed more than 1 MB. Each row is checked again on the server: new rows are added, changed rows updated (matched by name and country for exams, name for professions, code for languages), unchanged rows left alone and invalid or repeated rows skipped with a reason. All changes are saved together or not at all; nothing is ever deleted. New rows are added in batches and changed rows updated in batches inside one transaction. The import is kept in the history with its skipped rows, and audited. The response is the import’s summary: \`skippedCount\` says how many rows were skipped; read them from \`GET /{id}/skipped\` or download them from \`GET /{id}/skipped/export\`.`,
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
