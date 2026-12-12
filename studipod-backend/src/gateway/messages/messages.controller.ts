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
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  ConversationsQueryDto,
  MessagesQueryDto,
  ReportMessagesDto,
  SendMessageDto,
  StartConversationDto,
  UpdateConversationDto,
} from './dto/messages.dto';
import {
  ConversationDoc,
  ConversationListDoc,
  MessageDoc,
  MessagePageDoc,
  UnreadDoc,
} from './dto/messages.responses';
import { MESSAGES_DOC_ERRORS as E } from './messages.docs';
import {
  MessagesService,
  type ConversationListView,
  type ConversationView,
  type MessageView,
} from './messages.service';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const CONVERSATION_ID = ApiParam({ name: 'id', example: EXAMPLE_ID });
const UUID = new ParseUUIDPipe();

/**
 * Webapp Messages: one-to-one conversations between partners, delivery ticks, read, mute,
 * archive, delete for me, and reporting from chat. Blocking from chat uses
 * POST /v1/partners/blocks with source "messages". Every route needs the candidate access token.
 */
@ApiTags('Messages')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'messages', version: '1' })
@UseGuards(CandidateAuthGuard)
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get('conversations')
  @ApiOperation({
    summary: 'My conversations',
    description:
      'Every current partner (new partners included) and every conversation with messages, newest first. `all` hides archived chats, `unread` shows chats with unread messages or marked unread (archived included), `archived` only archived ones. Loading the list marks the other people’s messages delivered.',
  })
  @ApiDataResponse(HttpStatus.OK, ConversationListDoc, 'The conversations.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  list(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: ConversationsQueryDto,
  ): Promise<ConversationListView> {
    return this.messages.list(candidate.id, query.filter);
  }

  @Get('unread')
  @ApiOperation({
    summary: 'Unread conversations',
    description:
      'How many conversations have unread messages or are marked unread, archived ones left out. Drives the Messages badge.',
  })
  @ApiDataResponse(HttpStatus.OK, UnreadDoc, 'The count.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  unread(@CurrentCandidate() candidate: Candidate): Promise<{ count: number }> {
    return this.messages.unread(candidate.id);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Open a conversation',
    description:
      'Gets or opens the conversation with a connected partner. Neither of them may have blocked the other.',
  })
  @ApiDataResponse(HttpStatus.OK, ConversationDoc, 'The conversation.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notAllowed, E.rateLimited)
  start(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: StartConversationDto,
  ): Promise<ConversationView> {
    return this.messages.start(candidate.id, body.partnerId);
  }

  @Get('conversations/:id')
  @CONVERSATION_ID
  @ApiOperation({ summary: 'One conversation' })
  @ApiDataResponse(HttpStatus.OK, ConversationDoc, 'The conversation.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  one(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<ConversationView> {
    return this.messages.one(candidate.id, id);
  }

  @Get('conversations/:id/messages')
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Messages in a conversation',
    description:
      'Oldest first, at most `limit` (50 by default) before `before`. Messages the candidate deleted for themselves are left out. Loading them marks the other person’s messages delivered.',
  })
  @ApiDataResponse(HttpStatus.OK, MessagePageDoc, 'The page.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  page(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Query() query: MessagesQueryDto,
  ): Promise<{ items: MessageView[]; hasMore: boolean }> {
    return this.messages.messages(candidate.id, id, query);
  }

  @Post('conversations/:id/messages')
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Send a message',
    description:
      'Text of 1 to 2000 characters, at most 30 messages a minute. Archived chats stay archived.',
  })
  @ApiDataResponse(HttpStatus.CREATED, MessageDoc, 'The message, status "sent".')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.restricted,
    E.sendRateLimited,
  )
  send(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: SendMessageDto,
  ): Promise<MessageView> {
    return this.messages.send(candidate.id, id, body.text);
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Mark read',
    description: 'Marks the other person’s messages seen and clears "marked unread".',
  })
  @ApiNoContentResponse({ description: 'Read.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async read(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<void> {
    await this.messages.read(candidate.id, id);
  }

  @Patch('conversations/:id')
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Mute, archive or mark unread',
    description: 'Only for this candidate; the other person isn’t told.',
  })
  @ApiDataResponse(HttpStatus.OK, ConversationDoc, 'The conversation.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  update(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: UpdateConversationDto,
  ): Promise<ConversationView> {
    return this.messages.update(candidate.id, id, body);
  }

  @Delete('conversations/:id/messages/:messageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Delete for me',
    description: 'Hides the message for this candidate only. The other person still sees it.',
  })
  @ApiNoContentResponse({ description: 'Hidden.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async hide(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
  ): Promise<void> {
    await this.messages.hide(candidate.id, id, messageId);
  }

  @Post('reports')
  @HttpCode(HttpStatus.NO_CONTENT)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Report from chat',
    description:
      'Reports the other person, or some of their messages, to Moderation. Confidential: they never learn who reported them. `alsoBlock` blocks them too (source "messages").',
  })
  @ApiNoContentResponse({ description: 'Reported.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  async report(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: ReportMessagesDto,
  ): Promise<void> {
    await this.messages.report(candidate.id, body);
  }
}
