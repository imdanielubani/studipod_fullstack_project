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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  ConversationsQueryDto,
  DeclineRequestDto,
  EditMessageDto,
  MessagesQueryDto,
  ReactionDto,
  PresenceSettingsDto,
  SearchMessagesQueryDto,
  ReportMessagesDto,
  SendMessageDto,
  StartConversationDto,
  StoryReplyDto,
  UpdateConversationDto,
} from './dto/messages.dto';
import {
  ConversationDoc,
  ConversationListDoc,
  MessageDoc,
  MessagePageDoc,
  PresenceSettingsDoc,
  SearchPageDoc,
  StoryReplyDoc,
  UnreadDoc,
} from './dto/messages.responses';
import { MessageChangesService } from './message-changes.service';
import { MessageFilesService } from './message-files.service';
import { MessageSearchService, type SearchPageView } from './message-search.service';
import { MESSAGES_DOC_ERRORS as E } from './messages.docs';
import { invalidField } from './messages.errors';
import {
  MessagesService,
  type ConversationListView,
  type ConversationView,
  type MessageView,
  type MessagingSettingsView,
  type StoryReplyResult,
} from './messages.service';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const CONVERSATION_ID = ApiParam({ name: 'id', example: EXAMPLE_ID });
const UUID = new ParseUUIDPipe();

/**
 * Webapp Messages: one-to-one conversations between partners, study group chats, message
 * requests from anyone else, delivery ticks, read, mute, archive, files, replies, edit, delete for me (with undo)
 * and for everyone, reactions, search, online status and who can message you, and reporting
 * from chat. Blocking from chat uses POST /v1/partners/blocks with source "messages". Every
 * route needs the candidate access token.
 */
@ApiTags('Messages')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'messages', version: '1' })
@UseGuards(CandidateAuthGuard)
export class MessagesController {
  constructor(
    private readonly messages: MessagesService,
    private readonly searcher: MessageSearchService,
    private readonly changes: MessageChangesService,
    private readonly files: MessageFilesService,
  ) {}

  @Get('conversations')
  @ApiOperation({
    summary: 'My conversations',
    description:
      'Every current partner (new partners included), every conversation with messages, the chat of every study group the candidate is in (`kind: "group"`, with `group` and `partner: null`), and message requests the candidate opened but hasn’t sent yet, newest first. `all` hides archived chats, `unread` shows chats with unread messages or marked unread (archived included), `groups` only study group chats that aren’t archived, `archived` only archived ones, `requests` only message requests waiting for the candidate’s answer (they show in no other list, and `requestsCount` counts them). Loading the list marks the other people’s messages delivered, except in message requests and groups (groups show "sent" only).',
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
      'How many conversations have unread messages or are marked unread, archived ones and message requests left out. Drives the Messages badge.',
  })
  @ApiDataResponse(HttpStatus.OK, UnreadDoc, 'The count.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  unread(@CurrentCandidate() candidate: Candidate): Promise<{ count: number }> {
    return this.messages.unread(candidate.id);
  }

  @Get('search')
  @ApiOperation({
    summary: 'Search messages',
    description:
      'Finds `q` (2 to 100 characters, any case) in the text or file name of every conversation the candidate is in, archived ones included. Newest first, 20 at a time; pass the last match’s message id as `before` for more. Messages they deleted for themselves, messages deleted for everyone, messages StudiPod removed and message requests they deleted are never found.',
  })
  @ApiDataResponse(HttpStatus.OK, SearchPageDoc, 'The matches.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  search(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: SearchMessagesQueryDto,
  ): Promise<SearchPageView> {
    return this.searcher.search(candidate.id, query);
  }

  @Get('presence')
  @ApiOperation({
    summary: 'Messages privacy settings',
    description:
      'Settings › Privacy & visibility: "When you’re online or last seen" and "Read receipts" (both on by default) and "Who can message you" (`everyone` by default).',
  })
  @ApiDataResponse(HttpStatus.OK, PresenceSettingsDoc, 'The settings.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  presence(@CurrentCandidate() candidate: Candidate): Promise<MessagingSettingsView> {
    return this.messages.settings(candidate.id);
  }

  @Patch('presence')
  @ApiOperation({
    summary: 'Change online status, read receipts or who can message you',
    description:
      'Send one or both. `showOnline` off: nobody sees when this candidate is online or was last seen, and they no longer see anyone else’s; the people they talk to are told over Socket.IO (`presence:updated` on /chat). `readReceipts` off: nobody sees "Seen" on what they sent this candidate, and the candidate no longer sees "Seen" either; the people they talk to reload their conversations the same way. `whoCanMessage`: who may send them a message request from now on (requests already sent stay).',
  })
  @ApiDataResponse(HttpStatus.OK, PresenceSettingsDoc, 'The settings.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  setPresence(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: PresenceSettingsDto,
  ): Promise<MessagingSettingsView> {
    if (
      body.showOnline === undefined &&
      body.readReceipts === undefined &&
      body.whoCanMessage === undefined
    ) {
      throw invalidField(
        'showOnline',
        'isRequired',
        'Send at least one of showOnline, readReceipts and whoCanMessage.',
      );
    }
    return this.messages.updateSettings(candidate.id, body);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Open a conversation',
    description:
      'Gets or opens the conversation with another candidate. With a partner it is a normal conversation. With anyone else it is a message request, if their "Who can message you" allows it: the candidate may send one text message, then the other person accepts or deletes it. Neither may have blocked the other. At most 10 message requests in 24 hours. Opening a conversation with someone whose request you deleted accepts it.',
  })
  @ApiDataResponse(HttpStatus.OK, ConversationDoc, 'The conversation.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notAllowed, E.requestLimited, E.rateLimited)
  start(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: StartConversationDto,
  ): Promise<ConversationView> {
    return this.messages.start(candidate.id, body.partnerId);
  }

  @Post('story-replies')
  @ApiOperation({
    summary: 'Reply to a partner’s story',
    description:
      'Sends a direct message to the story’s owner, like replying to a story on Instagram: text, or one of the quick reaction emojis. It goes to their one-to-one conversation (opened if needed) and carries a `story` preview that both people see ("Replied to your story" / "You replied to their story"). The story must be live and the candidate a study partner of its owner, neither blocking the other; not their own story. Every rule of sending a message applies (30 a minute, restrictions, who can message). The owner gets it over Socket.IO (`message:created` on /chat) and the usual new message notice ("Replied to your story: <text>").',
  })
  @ApiDataResponse(HttpStatus.CREATED, StoryReplyDoc, 'The reply and its conversation.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notAllowed, E.restricted, E.sendRateLimited)
  replyToStory(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: StoryReplyDto,
  ): Promise<StoryReplyResult> {
    return this.messages.replyToStory(candidate.id, body.storyId, body.text);
  }

  @Post('conversations/:id/accept')
  @HttpCode(HttpStatus.OK)
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Accept a message request',
    description:
      'Both can write from now on (they don’t become partners), and the request moves to the candidate’s conversations. The sender is told over Socket.IO (`conversation:updated` on /chat).',
  })
  @ApiDataResponse(HttpStatus.OK, ConversationDoc, 'The conversation.')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.noRequest, E.rateLimited)
  accept(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<ConversationView> {
    return this.messages.acceptRequest(candidate.id, id);
  }

  @Post('conversations/:id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Delete a message request',
    description:
      'It disappears for the candidate. The sender isn’t told and still sees it waiting; they can’t write again. `alsoBlock` blocks them too (source "messages"), which lets the StudiPod team know in Moderation; the sender isn’t told.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.noRequest, E.rateLimited)
  async decline(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: DeclineRequestDto,
  ): Promise<void> {
    await this.messages.declineRequest(candidate.id, id, body.alsoBlock ?? false);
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
      'Oldest first, at most `limit` (50 by default) before `before`. Messages the candidate deleted for themselves are left out. Loading them marks the other person’s messages delivered (not in a message request).',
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
      'Text of 1 to 2000 characters, at most 30 messages a minute. `sharedPostId` sends a Feed post or reel the sender can see (the text is then an optional note); each person in the chat sees it only if it is shared with them. `sharedProfileId` sends a candidate’s profile as a card the same way (not both in one message; refused when the account isn’t active or either person blocked the other). Archived chats stay archived. `replyToId` quotes an earlier message of this conversation. In a message request the candidate opened, this is its one message (at most 10 requests in 24 hours). In a study group’s chat, `mentions` lists members written as "@Full Name": they get a "mentioned you" notice (in-app and push) instead of the new group message notice, even when they muted the group.',
  })
  @ApiDataResponse(HttpStatus.CREATED, MessageDoc, 'The message, status "sent".')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.restricted,
    E.sendRateLimited,
    E.requestLimited,
  )
  send(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: SendMessageDto,
  ): Promise<MessageView> {
    return this.messages.send(
      candidate.id,
      id,
      body.text ?? '',
      body.replyToId,
      undefined,
      body.mentions,
      { postId: body.sharedPostId, profileId: body.sharedProfileId },
    );
  }

  @Post('conversations/:id/messages/file')
  @CONVERSATION_ID
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'One JPG, PNG or WebP photo, or a PDF, up to 50 MB.',
        },
        text: { type: 'string', maxLength: 2000, description: 'Optional caption.' },
        replyToId: {
          type: 'string',
          format: 'uuid',
          description: 'Optional: replies to this message in the same conversation.',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Send a file',
    description:
      'One file per message, with an optional caption, with the same rules as sending text (it counts towards 30 a minute). The type is read from the contents, not the name; photos are turned upright, fitted inside 2560 px and saved again without camera details or location; PDFs are kept as sent. The file is stored privately: both people open it through short-lived signed links. Not in a message request’s one message.',
  })
  @ApiDataResponse(HttpStatus.CREATED, MessageDoc, 'The message, with its file.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.fileNotAllowed,
    E.restricted,
    E.fileTooLarge,
    E.fileUnsupported,
    E.sendRateLimited,
    E.filesUnavailable,
  )
  sendFile(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Req() request: FastifyRequest,
  ): Promise<MessageView> {
    return this.files.send(candidate.id, id, request);
  }

  @Patch('conversations/:id/messages/:messageId')
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Edit a message',
    description:
      'Changes the text of the candidate’s own message (a file’s caption), for 15 minutes after sending, with the same rules as sending. A file sent without a caption can’t be edited. Both people see "Edited". The earlier text is kept for Moderation only.',
  })
  @ApiDataResponse(HttpStatus.OK, MessageDoc, 'The message as edited.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notEditable,
    E.notAllowed,
    E.restricted,
    E.rateLimited,
  )
  edit(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
    @Body() body: EditMessageDto,
  ): Promise<MessageView> {
    return this.changes.edit(candidate.id, id, messageId, body.text);
  }

  @Delete('conversations/:id/messages/:messageId/everyone')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Delete for everyone',
    description:
      'The candidate’s own message, for 24 hours after sending: both people see "This message was deleted" and its reactions go; its file is no longer shown. Can’t be undone. The text and file are kept for Moderation only. Doing it again changes nothing.',
  })
  @ApiNoContentResponse({ description: 'Deleted for everyone.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.notEditable, E.rateLimited)
  async deleteForEveryone(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
  ): Promise<void> {
    await this.changes.deleteForEveryone(candidate.id, id, messageId);
  }

  @Put('conversations/:id/messages/:messageId/reaction')
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'React to a message',
    description:
      'One emoji per person per message (👍 ❤️ 😂 😮 😢 🙏); a new one replaces the candidate’s earlier one. Not on removed or deleted messages, and only while the candidate can still write to this person.',
  })
  @ApiDataResponse(HttpStatus.OK, MessageDoc, 'The message with its reactions.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notEditable,
    E.notAllowed,
    E.restricted,
    E.rateLimited,
  )
  react(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
    @Body() body: ReactionDto,
  ): Promise<MessageView> {
    return this.changes.react(candidate.id, id, messageId, body.emoji);
  }

  @Delete('conversations/:id/messages/:messageId/reaction')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Remove my reaction',
    description: 'Takes the candidate’s reaction away. Nothing changes if there was none.',
  })
  @ApiNoContentResponse({ description: 'Removed.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async unreact(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
  ): Promise<void> {
    await this.changes.unreact(candidate.id, id, messageId);
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiOperation({
    summary: 'Mark read',
    description:
      'Marks the other person’s messages seen and clears "marked unread". In a message request only the candidate’s own unread state changes: its sender gets no ticks.',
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
    description:
      'Hides the message for this candidate only, straight away. The other person still sees it. Undo with POST …/restore.',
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

  @Post('conversations/:id/messages/:messageId/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @CONVERSATION_ID
  @ApiParam({ name: 'messageId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Undo delete for me',
    description:
      'Shows a message this candidate deleted for themselves again. Nothing changes if it wasn’t hidden.',
  })
  @ApiNoContentResponse({ description: 'Shown again.' })
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.rateLimited)
  async unhide(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('messageId', UUID) messageId: string,
  ): Promise<void> {
    await this.messages.unhide(candidate.id, id, messageId);
  }

  @Post('reports')
  @HttpCode(HttpStatus.NO_CONTENT)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Report from chat',
    description:
      'Reports the other person, or some of their messages, to Moderation. Confidential: they never learn who reported them. `alsoBlock` blocks them too (source "messages"). In a study group’s chat choose messages from one member (source "groups"); that member is reported, and `alsoBlock` blocks them. A block sent with a report joins the report’s case without a second alert.',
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
