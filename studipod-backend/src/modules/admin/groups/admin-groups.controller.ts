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
import type { AdminGroupDetail, AdminGroupPage, AdminGroupsSummary } from './admin-group-views';
import { ADMIN_GROUPS_DOC_ERRORS as E } from './admin-groups.docs';
import { AdminGroupsService } from './admin-groups.service';
import {
  AdminGroupReasonDto,
  AdminGroupsQueryDto,
  AdminResolveGroupReportDto,
  AdminTransferGroupDto,
} from './dto/admin-groups.dto';
import {
  AdminGroupDetailDoc,
  AdminGroupPageDoc,
  AdminGroupsSummaryDoc,
} from './dto/admin-groups.responses';

type Admin = AuthenticatedAdministrator;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const GROUP_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The group.' });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('groups.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const manage = (summary: string, description: string) =>
  applyDecorators(
    RequirePermissions('groups.view', 'groups.manage'),
    HttpCode(HttpStatus.OK),
    GROUP_ID,
    ApiOperation({ summary, description: `${description} A reason is required. Audited.` }),
    ApiDataResponse(HttpStatus.OK, AdminGroupDetailDoc, 'The group.'),
    ApiErrorResponses(
      E.unauthenticated,
      E.forbidden,
      E.rateLimited,
      E.validation,
      E.notFound,
      E.invalidState,
    ),
  );

/**
 * Sidebar › Groups: study groups with their owner, members, reports and history. Reading
 * needs groups.view; every change needs groups.manage and a reason, and is audited. Message
 * contents are never returned (Moderation reads reported messages with its own access).
 */
@ApiTags('Admin groups')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/groups', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminGroupsController {
  constructor(private readonly groups: AdminGroupsService) {}

  @Get()
  @view(
    'Study groups',
    'Every study group, newest first, 20 a page: search by group name or the group admin’s name, email or usr_ reference; filter by status, exam and visibility. `counts` feeds the status tabs.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AdminGroupPageDoc, 'A page of groups.')
  list(@Query() query: AdminGroupsQueryDto): Promise<AdminGroupPage> {
    return this.groups.list(query);
  }

  @Get('summary')
  @view(
    'Study groups summary',
    'The Study groups badge: candidates’ reports about groups still open. The /admin socket sends the same count as `groups:summary` when it changes.',
  )
  @ApiDataResponse(HttpStatus.OK, AdminGroupsSummaryDoc, 'The open reports.')
  summary(): Promise<AdminGroupsSummary> {
    return this.groups.summary();
  }

  @Get(':id')
  @GROUP_ID
  @view(
    'A study group',
    'Members with roles, the group admin, pending invitations, suspension, status history, Moderation cases about messages in its chat and candidates’ reports about the group itself. Never message contents.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminGroupDetailDoc, 'The group.')
  detail(@Param('id') id: string): Promise<AdminGroupDetail> {
    return this.groups.detail(id);
  }

  @Post(':id/reports/:reportId/resolve')
  @RequirePermissions('groups.view', 'groups.manage')
  @HttpCode(HttpStatus.OK)
  @GROUP_ID
  @ApiParam({ name: 'reportId', example: EXAMPLE_ID, description: 'A report about the group.' })
  @ApiOperation({
    summary: 'Resolve a group report',
    description:
      'Closes a candidate’s report about the group with a note on what was done (also for a deleted group). The reporter and the group aren’t told. Audited.',
  })
  @ApiDataResponse(HttpStatus.OK, AdminGroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.notFound,
    E.alreadyResolved,
  )
  resolveReport(
    @Param('id') id: string,
    @Param('reportId') reportId: string,
    @Body() body: AdminResolveGroupReportDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.resolveReport(admin, id, reportId, body.note, requestContext(req));
  }

  @Post(':id/suspend')
  @manage(
    'Suspend a group',
    'Its chat becomes read-only, it leaves Discover and nothing in it can change; members are told (in-app and push).',
  )
  suspend(
    @Param('id') id: string,
    @Body() body: AdminGroupReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.suspend(admin, id, body.reason, requestContext(req));
  }

  @Post(':id/restore')
  @manage('Restore a group', 'A suspended group is active again; members are told.')
  restore(
    @Param('id') id: string,
    @Body() body: AdminGroupReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.restore(admin, id, body.reason, requestContext(req));
  }

  @Post(':id/delete')
  @manage(
    'Delete a group',
    'The group and its chat disappear for every member and pending invitations are withdrawn. Its messages stay for Moderation.',
  )
  remove(
    @Param('id') id: string,
    @Body() body: AdminGroupReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.remove(admin, id, body.reason, requestContext(req));
  }

  @Post(':id/members/:userId/remove')
  @ApiParam({ name: 'userId', example: EXAMPLE_ID })
  @manage(
    'Remove a member',
    'Anyone but the group admin (change the group admin first). They leave the group chat; their messages stay.',
  )
  removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() body: AdminGroupReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.removeMember(admin, id, userId, body.reason, requestContext(req));
  }

  @Post(':id/transfer')
  @manage(
    'Change the group admin',
    'Another member becomes the group admin; the previous group admin becomes a moderator.',
  )
  transfer(
    @Param('id') id: string,
    @Body() body: AdminTransferGroupDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupDetail> {
    return this.groups.transfer(admin, id, body.userId, body.reason, requestContext(req));
  }
}
