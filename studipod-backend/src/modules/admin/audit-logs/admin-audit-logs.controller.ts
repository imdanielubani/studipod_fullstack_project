import { Controller, Get, HttpStatus, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiDataResponse, ApiErrorResponses } from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import { ADMIN_AUDIT_LOGS_DOC_ERRORS as E } from './admin-audit-logs.docs';
import {
  AdminAuditLogsService,
  type AuditDetailView,
  type AuditFiltersView,
  type AuditPage,
} from './admin-audit-logs.service';
import { AUDIT_LOG_RULES as RULES } from './admin-audit-logs.constants';
import { AuditLogFiltersDto, AuditLogQueryDto } from './dto/admin-audit-logs.dto';
import { AuditDetailDoc, AuditFiltersDoc, AuditPageDoc } from './dto/admin-audit-logs.responses';

/**
 * Admin & Security › Audit log: every sign-in, security event and change made in the
 * console, newest first. Read only (the log is append-only); needs audit.view.
 */
@ApiTags('Admin audit log')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/audit-logs', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
@RequirePermissions('audit.view')
export class AdminAuditLogsController {
  constructor(private readonly logs: AdminAuditLogsService) {}

  @Get()
  @ApiOperation({
    summary: 'Audit log',
    description:
      'Newest first, 20 a page (at most 50). Filter by administrator, area, outcome, days (UTC, inclusive) and what the event was about (`targetType` + `targetId`); `q` searches the email entered, the event name and the administrator’s name or email. Each row has the event in plain words and, where there is one, a console link to what it was about.',
  })
  @ApiDataResponse(HttpStatus.OK, AuditPageDoc, 'A page of events.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation)
  list(@Query() query: AuditLogQueryDto): Promise<AuditPage> {
    return this.logs.list(query);
  }

  @Get('filters')
  @ApiOperation({
    summary: 'Audit log filters',
    description: 'Areas, target types and every administrator who appears in the log.',
  })
  @ApiDataResponse(HttpStatus.OK, AuditFiltersDoc, 'The filter choices.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited)
  filters(): Promise<AuditFiltersView> {
    return this.logs.filters();
  }

  @Get('export')
  @ApiOperation({
    summary: 'Export the audit log',
    description: `The same filters as the list, as CSV, newest first, at most ${RULES.exportMaxRows.toLocaleString('en-GB')} rows. \`X-Total-Rows\` has how many matched and \`X-Truncated\` says whether rows were left out. The export is itself recorded (admin.audit.exported).`,
  })
  @ApiProduces('text/csv')
  @ApiResponse({ status: HttpStatus.OK, description: 'A CSV file.', schema: { type: 'string' } })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation)
  async export(
    @Query() query: AuditLogFiltersDto,
    @CurrentAdministrator() admin: AuthenticatedAdministrator,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const file = await this.logs.exportCsv(admin, query, requestContext(req));
    await reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="audit-log.csv"')
      .header('Cache-Control', 'no-store')
      .header('X-Total-Rows', String(file.total))
      .header('X-Truncated', String(file.truncated))
      .send(file.stream);
  }

  @Get(':id')
  @ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ApiOperation({
    summary: 'An audit log entry',
    description:
      'The row, plus the browser’s user agent, the request id and the stored details. Codes, tokens, passwords and other secrets are never shown ("[hidden]").',
  })
  @ApiDataResponse(HttpStatus.OK, AuditDetailDoc, 'The entry.')
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound)
  detail(@Param('id') id: string): Promise<AuditDetailView> {
    return this.logs.detail(id);
  }
}
