import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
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
import { ADMIN_SUPPORT_DOC_ERRORS as E } from './admin-support.docs';
import { AdminSupportActions } from './admin-support-actions.service';
import {
  AdminSupportAgentsService,
  type SupportAgentsView,
  type SupportSummaryView,
} from './admin-support-agents.service';
import { AdminSupportTicketsService } from './admin-support-tickets.service';
import type { AdminTicketDetail, AdminTicketPage } from './admin-support-views';
import {
  AdminTicketAssignDto,
  AdminTicketNoteDto,
  AdminTicketReplyDto,
  AdminTicketsQueryDto,
  AdminTicketUpdateDto,
} from './dto/admin-support.dto';
import {
  AdminSupportSummaryDoc,
  AdminTicketDetailDoc,
  AdminTicketPageDoc,
  SupportAgentsDoc,
} from './dto/admin-support.responses';

type Admin = AuthenticatedAdministrator;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const TICKET_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The ticket.' });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('tickets.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/** A change to one ticket: returns the ticket, audited. */
const change = (
  permission: 'tickets.reply' | 'tickets.assign',
  summary: string,
  description: string,
  ...errors: DocumentedError[]
) =>
  applyDecorators(
    RequirePermissions('tickets.view', permission),
    HttpCode(HttpStatus.OK),
    TICKET_ID,
    ApiOperation({ summary, description: `${description} Audited.` }),
    ApiDataResponse(HttpStatus.OK, AdminTicketDetailDoc, 'The ticket.'),
    ApiErrorResponses(
      E.unauthenticated,
      E.forbidden,
      E.rateLimited,
      E.validation,
      E.notFound,
      ...errors,
    ),
  );

/**
 * Sidebar › Support: tickets candidates send from Help › Contact support. Reading needs
 * tickets.view; replies, internal notes, status, priority and category need tickets.reply;
 * assigning needs tickets.assign. Every change is written to the ticket's history and the
 * audit log. Candidates never see internal notes.
 */
@ApiTags('Admin support')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/support', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminSupportController {
  constructor(
    private readonly tickets: AdminSupportTicketsService,
    private readonly actions: AdminSupportActions,
    private readonly team: AdminSupportAgentsService,
  ) {}

  @Get('summary')
  @view(
    'Support counts',
    'For the sidebar badge and the Tickets page: open, waiting on the candidate, unassigned, assigned to you, waiting for a first reply (the dashboard’s Pending tickets) and overdue.',
  )
  @ApiDataResponse(HttpStatus.OK, AdminSupportSummaryDoc, 'The counts.')
  summary(@CurrentAdministrator() admin: Admin): Promise<SupportSummaryView> {
    return this.team.summary(admin);
  }

  @Get('agents')
  @view(
    'Support agents',
    'Active administrators whose role includes tickets.reply (who can be assigned tickets), with their open and waiting tickets, tickets resolved in the last 7 days and the 8-ticket capacity. Roles are managed in Administration.',
  )
  @ApiDataResponse(HttpStatus.OK, SupportAgentsDoc, 'The agents.')
  agents(@CurrentAdministrator() admin: Admin): Promise<SupportAgentsView> {
    return this.team.agents(admin);
  }

  @Get('tickets')
  @view(
    'Support tickets',
    'Latest activity first, 20 a page. Filter by status, priority, category (topic), assignee ("me", "unassigned" or an administrator id) and the date sent; search by ticket number, subject, or the candidate’s name or email. `counts` feeds the status tabs.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AdminTicketPageDoc, 'A page of tickets.')
  list(
    @CurrentAdministrator() admin: Admin,
    @Query() query: AdminTicketsQueryDto,
  ): Promise<AdminTicketPage> {
    return this.tickets.list(admin, query);
  }

  @Get('tickets/:id')
  @TICKET_ID
  @view(
    'A support ticket',
    'The candidate, the conversation (their messages, replies from support and internal notes, oldest first), details and the history of changes.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminTicketDetailDoc, 'The ticket.')
  detail(@Param('id') id: string): Promise<AdminTicketDetail> {
    return this.tickets.detail(id);
  }

  @Get('tickets/:id/messages/:messageId/screenshot')
  @TICKET_ID
  @ApiParam({
    name: 'messageId',
    example: EXAMPLE_ID,
    description: 'A thread entry; the ticket id for the screenshot sent with the ticket.',
  })
  @view(
    'A screenshot on a ticket',
    'The image itself (not JSON). Screenshots are kept privately with the ticket, never in public storage, and are never cached.',
    E.notFound,
  )
  @ApiProduces('image/png', 'image/jpeg')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The image.',
    schema: { type: 'string', format: 'binary' },
  })
  async screenshot(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const image = await this.tickets.screenshot(id, messageId);
    await reply
      .header('Content-Type', image.contentType)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(Buffer.from(image.data));
  }

  @Post('tickets/:id/replies')
  @change(
    'tickets.reply',
    'Reply to the candidate',
    'Adds the reply to the conversation and tells the candidate (in-app notification and the "Support replied" email with the reply). The ticket then waits on the candidate, or is resolved with `resolve: true` (Reply and resolve). The first reply sets the first response time.',
  )
  reply(
    @Param('id') id: string,
    @Body() body: AdminTicketReplyDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminTicketDetail> {
    return this.actions.reply(admin, id, body.message, body.resolve ?? false, requestContext(req));
  }

  @Post('tickets/:id/notes')
  @change(
    'tickets.reply',
    'Add an internal note',
    'Only administrators ever see notes. The candidate isn’t told and the status doesn’t change.',
  )
  note(
    @Param('id') id: string,
    @Body() body: AdminTicketNoteDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminTicketDetail> {
    return this.actions.note(admin, id, body.note, requestContext(req));
  }

  @Post('tickets/:id/assign')
  @change(
    'tickets.assign',
    'Assign or unassign a ticket',
    'To an active administrator whose role includes tickets.reply, or `null` to unassign. Choosing the current assignee again changes nothing.',
    E.invalidAssignee,
  )
  assign(
    @Param('id') id: string,
    @Body() body: AdminTicketAssignDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminTicketDetail> {
    return this.actions.assign(admin, id, body.administratorId, requestContext(req));
  }

  @Patch('tickets/:id')
  @change(
    'tickets.reply',
    'Change status, priority or category',
    'Send at least one. Resolved and closed record the time (the candidate can reopen the ticket by replying within 7 days); open or waiting on the candidate reopens a finished ticket. Values that don’t change are ignored.',
  )
  update(
    @Param('id') id: string,
    @Body() body: AdminTicketUpdateDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminTicketDetail> {
    return this.actions.update(admin, id, body, requestContext(req));
  }
}
