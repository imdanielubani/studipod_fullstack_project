import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import {
  NotificationPreferencesService,
  type PreferencesView,
} from '../../modules/notifications/notification-preferences.service';
import { NOTIFICATION_RULES as RULES } from '../../modules/notifications/notifications.constants';
import {
  NotificationsService,
  type NotificationPage,
} from '../../modules/notifications/notifications.service';
import { PushSubscriptionsService } from '../../modules/push-notifications/push-subscriptions.service';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  NotificationsQueryDto,
  PushSubscriptionDto,
  ReadNotificationsDto,
  RemovePushSubscriptionDto,
  UpdatePreferencesDto,
} from './dto/notifications.dto';
import {
  NotificationPageDoc,
  PreferencesDoc,
  PushSubscriptionCreatedDoc,
  UnreadCountDoc,
} from './dto/notifications.responses';
import { NOTIFICATIONS_DOC_ERRORS as E } from './notifications.docs';

type Candidate = AuthenticatedCandidate;

/**
 * Webapp notifications: the bell and the Notifications page, mark read, Settings ›
 * Notifications (email and push per group, quiet hours) and this browser's push
 * subscription. Every route needs the candidate access token.
 */
@ApiTags('Notifications')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'notifications', version: '1' })
@UseGuards(CandidateAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly preferences: NotificationPreferencesService,
    private readonly subscriptions: PushSubscriptionsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My notifications',
    description:
      'Newest first, `limit` (20 by default) after `cursor`. Titles and bodies are rendered now from the current in-app wording. A conversation has one unread message notification that counts its new messages.',
  })
  @ApiDataResponse(HttpStatus.OK, NotificationPageDoc, 'The page and the unread count.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  list(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: NotificationsQueryDto,
  ): Promise<NotificationPage> {
    return this.notifications.list(
      candidate.id,
      query.cursor,
      query.limit ?? RULES.defaultPageSize,
    );
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Unread count', description: 'Drives the dot on the bell.' })
  @ApiDataResponse(HttpStatus.OK, UnreadCountDoc, 'The count.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async unreadCount(@CurrentCandidate() candidate: Candidate): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(candidate.id) };
  }

  @Post('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Mark read',
    description:
      'Marks these notifications (or, without `ids`, all of them) read. Other tabs and devices get `notification:read`.',
  })
  @ApiNoContentResponse({ description: 'Read.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  async read(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: ReadNotificationsDto,
  ): Promise<void> {
    await this.notifications.markRead(candidate.id, body.ids);
  }

  @Get('preferences')
  @ApiOperation({
    summary: 'Notification settings',
    description:
      'Email and push for each group (account notices can’t be changed), quiet hours, and whether push is available with the public key to subscribe with.',
  })
  @ApiDataResponse(HttpStatus.OK, PreferencesDoc, 'The settings.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  getPreferences(@CurrentCandidate() candidate: Candidate): Promise<PreferencesView> {
    return this.preferences.get(candidate.id);
  }

  @Patch('preferences')
  @ApiOperation({
    summary: 'Change notification settings',
    description:
      'Only the groups and fields sent change. `quietHours: null` turns quiet hours off; push waits until they end (session reminders don’t wait).',
  })
  @ApiDataResponse(HttpStatus.OK, PreferencesDoc, 'The settings.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  updatePreferences(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: UpdatePreferencesDto,
  ): Promise<PreferencesView> {
    return this.preferences.update(candidate.id, body);
  }

  @Post('push-subscriptions')
  @ApiOperation({
    summary: 'Turn on push in this browser',
    description:
      'Saves the browser’s push subscription (or moves it to this account). Answers 409 while push isn’t set up on the server.',
  })
  @ApiDataResponse(HttpStatus.CREATED, PushSubscriptionCreatedDoc, 'Saved.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.pushUnavailable, E.rateLimited)
  subscribe(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: PushSubscriptionDto,
    @Req() request: FastifyRequest,
  ): Promise<{ id: string }> {
    return this.subscriptions.subscribe(candidate.id, body, requestContext(request).userAgent);
  }

  @Delete('push-subscriptions')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Turn off push in this browser',
    description: 'Forgets this browser’s subscription. Succeeds when it is already gone.',
  })
  @ApiNoContentResponse({ description: 'Removed.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  async unsubscribe(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: RemovePushSubscriptionDto,
  ): Promise<void> {
    await this.subscriptions.unsubscribe(candidate.id, body.endpoint);
  }
}
