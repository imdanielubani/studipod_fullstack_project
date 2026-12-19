import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  CreateSupportTicketDto,
  ReplySupportTicketDto,
  SupportSummaryDoc,
  SupportTicketDetailDoc,
  SupportTicketDoc,
} from './dto/support.dto';
import { SupportScreenshotsService } from './support-screenshots.service';
import {
  SupportTicketsService,
  type SupportTicketDetailView,
  type SupportTicketView,
} from './support-tickets.service';
import { SUPPORT_RULES } from './support.constants';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';

const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const TICKET_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The ticket.' });
const MESSAGE_ID = ApiParam({
  name: 'messageId',
  example: EXAMPLE_ID,
  description: 'A thread entry; the ticket id for the message the ticket was sent with.',
});

/**
 * Help › Contact support in the webapp. Tickets go to the support team and are counted
 * on the admin dashboard (Open tickets, Pending tickets). Every route needs the
 * candidate access token.
 */
@ApiTags('Support')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'support/tickets', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SupportController {
  constructor(
    private readonly tickets: SupportTicketsService,
    private readonly screenshots: SupportScreenshotsService,
  ) {}

  @Post()
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Contact support: send a ticket',
    description:
      'Creates an open ticket with normal priority. Support sees it at once and answers on the ticket (the candidate gets an in-app notification and an email). To add a screenshot, send it next with PUT /support/tickets/{id}/screenshot.',
  })
  @ApiDataResponse(HttpStatus.CREATED, SupportTicketDoc, 'Sent. Show the ticket number.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  create(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CreateSupportTicketDto,
    @Req() request: FastifyRequest,
  ): Promise<SupportTicketView> {
    return this.tickets.create(candidate.id, body, requestContext(request).userAgent);
  }

  @Get()
  @ApiOperation({
    summary: 'List My tickets',
    description: `The candidate’s tickets, newest first (at most ${SUPPORT_RULES.listLimit}).`,
  })
  @ApiDataListResponse(HttpStatus.OK, SupportTicketDoc, 'My tickets (empty if none).')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  list(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<SupportTicketView[]> {
    return this.tickets.list(candidate.id);
  }

  @Put(':id/screenshot')
  @StrictRateLimit()
  @ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['screenshot'],
      properties: {
        screenshot: { type: 'string', format: 'binary', description: 'JPG or PNG, up to 5 MB.' },
      },
    },
  })
  @ApiOperation({
    summary: 'Add a screenshot to a ticket just sent',
    description:
      'Once per ticket, within 15 minutes of sending. The type is read from the file contents. Screenshots are kept privately with the ticket, never in public storage.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportTicketDoc, 'Added. `hasScreenshot` is true.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.screenshotNotAllowed,
    E.screenshotTooLarge,
    E.screenshotUnsupported,
    E.rateLimited,
  )
  attachScreenshot(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ): Promise<SupportTicketView> {
    return this.screenshots.attachToTicket(candidate.id, id, request);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Unread support replies',
    description: 'How many tickets have a reply from support the candidate hasn’t opened yet.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportSummaryDoc, 'The count.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  summary(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<{ unread: number }> {
    return this.tickets.summary(candidate.id);
  }

  @Get(':id')
  @TICKET_ID
  @ApiOperation({
    summary: 'A ticket and its conversation',
    description:
      'The message the ticket was sent with, then replies from support (named by the agent’s display name) and the candidate, oldest first. Internal notes of the team never appear. Opening the ticket marks support’s replies read.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportTicketDetailDoc, 'The ticket.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  detail(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
  ): Promise<SupportTicketDetailView> {
    return this.tickets.detail(candidate.id, id);
  }

  @Post(':id/replies')
  @StrictRateLimit()
  @TICKET_ID
  @ApiOperation({
    summary: 'Reply to support',
    description:
      'Adds the candidate’s message and hands the ticket back to support (status open). A resolved or closed ticket reopens when the reply comes within 7 days of it being resolved or closed; later replies are refused, send a new ticket instead. To add a screenshot, send it next with PUT /support/tickets/{id}/messages/{messageId}/screenshot.',
  })
  @ApiDataResponse(
    HttpStatus.CREATED,
    SupportTicketDetailDoc,
    'Sent. The last thread entry is the reply.',
  )
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.ticketLocked, E.rateLimited)
  reply(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
    @Body() body: ReplySupportTicketDto,
  ): Promise<SupportTicketDetailView> {
    return this.tickets.reply(candidate.id, id, body.message);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @TICKET_ID
  @ApiOperation({
    summary: 'Close a ticket',
    description:
      'The candidate no longer needs help. Closing a closed ticket changes nothing. A reply within 7 days reopens it.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportTicketDetailDoc, 'Closed.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  close(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
  ): Promise<SupportTicketDetailView> {
    return this.tickets.close(candidate.id, id);
  }

  @Put(':id/messages/:messageId/screenshot')
  @StrictRateLimit()
  @TICKET_ID
  @MESSAGE_ID
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['screenshot'],
      properties: {
        screenshot: { type: 'string', format: 'binary', description: 'JPG or PNG, up to 5 MB.' },
      },
    },
  })
  @ApiOperation({
    summary: 'Add a screenshot to a reply just sent',
    description:
      'Once per reply, on the candidate’s own reply, within 15 minutes of sending. Kept privately with the ticket, never in public storage.',
  })
  @ApiDataResponse(HttpStatus.OK, SupportTicketDetailDoc, 'Added. The reply has `hasScreenshot`.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.screenshotNotAllowed,
    E.screenshotTooLarge,
    E.screenshotUnsupported,
    E.rateLimited,
  )
  attachReplyScreenshot(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Req() request: FastifyRequest,
  ): Promise<SupportTicketDetailView> {
    return this.screenshots.attachToReply(candidate.id, id, messageId, request);
  }

  @Get(':id/messages/:messageId/screenshot')
  @TICKET_ID
  @MESSAGE_ID
  @ApiOperation({
    summary: 'A screenshot on the candidate’s ticket',
    description:
      'The image itself (not JSON), for the ticket page. Use the ticket id as messageId for the screenshot sent with the ticket. Never cached.',
  })
  @ApiProduces('image/png', 'image/jpeg')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The image.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async screenshot(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const image = await this.screenshots.read(candidate.id, id, messageId);
    await reply
      .header('Content-Type', image.contentType)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(Buffer.from(image.data));
  }
}
