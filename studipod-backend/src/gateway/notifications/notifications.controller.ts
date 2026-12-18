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
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { requestContext } from '../../common/utils/request-context';
import {
  NotificationPreferencesService,
  type PreferencesView,
} from '../../modules/notifications/notification-preferences.service';
import { NOTIFICATION_RULES as RULES } from '../../modules/notifications/notifications.constants';
import { notificationNotFound } from '../../modules/notifications/notifications.errors';
import {
  NotificationsService,
  type NotificationPage,
} from '../../modules/notifications/notifications.service';
import { PushSubscriptionsService } from '../../modules/push-notifications/push-subscriptions.service';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  ClearNotificationsQueryDto,
  NotificationsQueryDto,
  PushSubscriptionDto,
  ReadNotificationsDto,
  RemovePushSubscriptionDto,
  TestPushDto,
  UpdatePreferencesDto,
} from './dto/notifications.dto';
import {
  NotificationsClearedDoc,
  NotificationPageDoc,
  PreferencesDoc,
  PushSubscriptionCreatedDoc,
  TestPushSentDoc,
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

  @Delete()
  @ApiOperation({
    summary: 'Clear all',
    description:
      'Deletes every notification of this candidate, read and unread, created at or before `upTo` (the newest one they were looking at; leave out for all), so one that arrives meanwhile stays. Other tabs and devices get `notification:deleted` with `ids: null`.',
  })
  @ApiDataResponse(
    HttpStatus.OK,
    NotificationsClearedDoc,
    'How many were deleted, and the unread count left.',
  )
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  clear(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: ClearNotificationsQueryDto,
  ): Promise<{ deleted: number; unreadCount: number }> {
    return this.notifications.clear(candidate.id, query.upTo ? new Date(query.upTo) : undefined);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a notification',
    description:
      'Deletes one of this candidate’s notifications. Other tabs and devices get `notification:deleted` with its id and the new unread count.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  async remove(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    if (!(await this.notifications.remove(candidate.id, id))) {
      throw notificationNotFound('notification');
    }
  }

  @Get('preferences')
  @ApiOperation({
    summary: 'Notification settings',
    description:
      'Email and push for each group (account notices can’t be changed), quiet hours, whether push is available with the public key to subscribe with, the session reminders the candidate keeps (`reminderTimes`) out of the ones the reminder rules send now (`availableReminderTimes`, minutes before the session), and how study group update emails come (`groupDigest`). Groups: `messages`, `groups` (study groups), `sessions`, `partners`, `reminders`, `announcements`, `account` (always on), `updates`, `feed` (in-app and push only) and `billing` (plan and payments; nothing is sent in it until billing exists, but the choice is kept). In-app notices are always on.',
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
      'Only the groups and fields sent change. `quietHours: null` turns quiet hours off; push waits until they end (session reminders don’t wait). `reminderTimes` lists the session reminders to keep, each one of `availableReminderTimes` (an empty list means no session reminders; a reminder the rules don’t send now keeps its earlier choice). `groupDigest`: `daily` or `weekly` holds study group update emails (not in-app or push) for one digest at 08:00 in the profile’s time zone (weekly on Monday); nothing is held while email is off for study groups. Going back to `instant` sends what was held within the hour.',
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
      'Saves the browser’s push subscription (or moves it to this account) and links it to this sign-in, so logging out or being signed out there stops push to it. The webapp sends it again on every start. Answers 409 while push isn’t set up on the server.',
  })
  @ApiDataResponse(HttpStatus.CREATED, PushSubscriptionCreatedDoc, 'Saved.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.pushUnavailable, E.rateLimited)
  subscribe(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: PushSubscriptionDto,
    @Req() request: FastifyRequest,
  ): Promise<{ id: string }> {
    return this.subscriptions.subscribe(
      candidate.id,
      body,
      requestContext(request).userAgent,
      candidate.sessionId,
    );
  }

  @Post('push-subscriptions/test')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Send a test notification',
    description:
      'Sends “StudiPod test notification” to this browser (`endpoint`) or, without one, to every browser of the account that is still signed in. It ignores quiet hours and push settings, and opens Settings › Notifications. Rate limited like sign-in.',
  })
  @ApiDataResponse(HttpStatus.OK, TestPushSentDoc, 'Sent.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.pushNoDevice,
    E.pushUnavailable,
    E.rateLimited,
    E.pushTestFailed,
  )
  sendTestPush(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: TestPushDto,
  ): Promise<{ sent: number }> {
    return this.subscriptions.sendTest(candidate.id, body.endpoint);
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
