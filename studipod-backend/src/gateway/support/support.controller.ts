import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CreateSupportTicketDto, SupportTicketDoc } from './dto/support.dto';
import { SupportTicketsService, type SupportTicketView } from './support-tickets.service';
import { SUPPORT_RULES } from './support.constants';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';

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
  constructor(private readonly tickets: SupportTicketsService) {}

  @Post()
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Contact support: send a ticket',
    description:
      'Creates an open ticket with normal priority. Support sees it at once; the reply goes to the candidate’s email. To add a screenshot, send it next with PUT /support/tickets/{id}/screenshot.',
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
    return this.tickets.attachScreenshot(candidate.id, id, request);
  }
}
