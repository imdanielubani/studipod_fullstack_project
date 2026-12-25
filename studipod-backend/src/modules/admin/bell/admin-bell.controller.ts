import {
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiException } from '../../../common/exceptions/api.exception';
import { ApiDataResponse, ApiErrorResponses } from '../../../common/swagger/api-docs';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
} from '../../authentication/admin/guards/admin-auth.guard';
import { ADMIN_BELL_ERROR_CODES as CODES } from './admin-bell.constants';
import { ADMIN_BELL_DOC_ERRORS as E } from './admin-bell.docs';
import { AdminBell, type AdminNotificationPage } from './admin-bell.service';
import { AdminBellQueryDto } from './dto/admin-bell.dto';
import { AdminBellUnreadDoc, AdminNotificationPageDoc } from './dto/admin-bell.responses';

type Admin = AuthenticatedAdministrator;

const notFound = (): HttpException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this notification.',
  });

/**
 * The header bell of the admin dashboard: each administrator's own notices (new resources
 * from candidates, reported resources, and more later). Every signed-in administrator has
 * one; no permission is needed to read your own. New notices also arrive on the /admin
 * socket as `admin-notifications:new { id, unreadCount }`; reading sends
 * `admin-notifications:read { unreadCount }` to the administrator's other tabs.
 */
@ApiTags('Admin notifications bell')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/notifications', version: '1' })
@UseGuards(AdminAuthGuard)
export class AdminBellController {
  constructor(private readonly bell: AdminBell) {}

  @Get()
  @ApiOperation({
    summary: 'My notifications',
    description:
      'The administrator’s bell, newest first, with the unread count. Pass `nextCursor` as `before` for older ones.',
  })
  @ApiDataResponse(HttpStatus.OK, AdminNotificationPageDoc, 'A page of notices.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  list(
    @CurrentAdministrator() admin: Admin,
    @Query() query: AdminBellQueryDto,
  ): Promise<AdminNotificationPage> {
    return this.bell.list(admin.id, query.before, query.limit);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all read', description: 'Every notice in the bell is read.' })
  @ApiDataResponse(HttpStatus.OK, AdminBellUnreadDoc, 'The unread count (0).')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async readAll(@CurrentAdministrator() admin: Admin): Promise<{ unreadCount: number }> {
    return { unreadCount: await this.bell.markAllRead(admin.id) };
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', format: 'uuid', description: 'A notice in this administrator’s bell.' })
  @ApiOperation({ summary: 'Mark one read', description: 'Reading it again changes nothing.' })
  @ApiDataResponse(HttpStatus.OK, AdminBellUnreadDoc, 'The unread count now.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  async read(
    @CurrentAdministrator() admin: Admin,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ unreadCount: number }> {
    const unreadCount = await this.bell.markRead(admin.id, id);
    if (unreadCount === null) throw notFound();
    return { unreadCount };
  }
}
