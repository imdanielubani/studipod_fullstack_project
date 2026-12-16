import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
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
import {
  AdminAnnouncementsService,
  type AnnouncementChallenge,
  type AnnouncementPage,
  type AnnouncementView,
} from './admin-announcements.service';
import {
  AdminNotificationDeliveriesService,
  type DeliveryDetail,
  type DeliveryItem,
  type DeliveryPage,
} from './admin-notification-deliveries.service';
import {
  AdminNotificationTemplatesService,
  type TemplateDetail,
  type TemplatePage,
  type TemplateSummary,
} from './admin-notification-templates.service';
import { ADMIN_NOTIFICATIONS_DOC_ERRORS as E } from './admin-notifications.docs';
import { NOTIFICATION_RULES as RULES } from '../../notifications/notifications.constants';
import { AdminReminderRulesService, type ReminderRulesView } from './admin-reminder-rules.service';
import {
  AnnouncementCodeDto,
  AnnouncementsQueryDto,
  CreateAnnouncementDto,
  DeliveriesQueryDto,
  OptionalReasonDto,
  PublishTemplateDto,
  ReasonDto,
  TemplatesQueryDto,
  UpdateReminderRuleDto,
} from './dto/admin-notifications.dto';
import {
  AnnouncementChallengeDoc,
  AnnouncementDoc,
  AnnouncementPageDoc,
  DeliveryDetailDoc,
  DeliveryDoc,
  DeliveryPageDoc,
  ReminderRulesDoc,
  TemplateDetailDoc,
  TemplatePageDoc,
  TemplateSummaryDoc,
  TestSentDoc,
} from './dto/admin-notifications.responses';

type Admin = AuthenticatedAdministrator;
const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('notifications.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('notifications.view', 'notifications.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const announce = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('notifications.view', 'notifications.announce'),
    StrictRateLimit(),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.announcementForbidden, E.rateLimited, ...errors),
  );

/**
 * Sidebar › Settings › Notifications: templates (push, in-app and candidate emails), the
 * Delivery log and the Reminder rules. Reading needs notifications.view; changes need
 * notifications.manage and are audited with their reason.
 */
@ApiTags('Admin notifications')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/notifications', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminNotificationsController {
  constructor(
    private readonly templates: AdminNotificationTemplatesService,
    private readonly deliveries: AdminNotificationDeliveriesService,
    private readonly rules: AdminReminderRulesService,
    private readonly announcements: AdminAnnouncementsService,
  ) {}

  @Get('templates')
  @view(
    'List notification templates',
    'Push and in-app messages from the catalogue and every candidate email, with how many were delivered in the last 7 days. Filter by `channel` and `search` (name or key).',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, TemplatePageDoc, 'The page.')
  listTemplates(@Query() query: TemplatesQueryDto): Promise<TemplatePage> {
    return this.templates.list(query);
  }

  @Get('templates/:channel/:key')
  @view(
    'Get a push or in-app template',
    'The published wording, the fields it may use with examples, and the length limits. Email wording is edited in Email templates.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, TemplateDetailDoc, 'The template.')
  getTemplate(
    @Param('channel') channel: string,
    @Param('key') key: string,
  ): Promise<TemplateDetail> {
    return this.templates.detail(channel, key);
  }

  @Put('templates/:channel/:key')
  @change(
    'Publish push or in-app wording',
    'Replaces the wording at once (within 30 seconds in the worker). Fields may be written {{partnerName}} or {partner name}.',
    E.validation,
    E.unknownField,
    E.tooLong,
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, TemplateDetailDoc, 'The published template.')
  publish(
    @Param('channel') channel: string,
    @Param('key') key: string,
    @Body() body: PublishTemplateDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<TemplateDetail> {
    return this.templates.publish(channel, key, body, admin, requestContext(request));
  }

  @Post('templates/:channel/:key/turn-off')
  @HttpCode(HttpStatus.OK)
  @change(
    'Turn a message off',
    'Push, in-app or a candidate email. Nobody receives it on this channel until it is turned on; skipped sends are logged as turned-off-by-admin.',
    E.validation,
    E.notFound,
    E.alwaysOn,
  )
  @ApiDataResponse(HttpStatus.OK, TemplateSummaryDoc, 'The message.')
  turnOff(
    @Param('channel') channel: string,
    @Param('key') key: string,
    @Body() body: ReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<TemplateSummary> {
    return this.templates.setEnabled(
      channel,
      key,
      false,
      body.reason,
      admin,
      requestContext(request),
    );
  }

  @Post('templates/:channel/:key/turn-on')
  @HttpCode(HttpStatus.OK)
  @change(
    'Turn a message on',
    'Succeeds when it is already on.',
    E.validation,
    E.notFound,
    E.alwaysOn,
  )
  @ApiDataResponse(HttpStatus.OK, TemplateSummaryDoc, 'The message.')
  turnOn(
    @Param('channel') channel: string,
    @Param('key') key: string,
    @Body() body: OptionalReasonDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<TemplateSummary> {
    return this.templates.setEnabled(
      channel,
      key,
      true,
      body.reason,
      admin,
      requestContext(request),
    );
  }

  @Post('templates/:channel/:key/test')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Send a test to myself',
    'Emails the message with sample details to the signed-in administrator. Push and in-app tests aren’t available.',
    E.notFound,
    E.testEmailOnly,
    E.testNotSent,
  )
  @ApiDataResponse(HttpStatus.OK, TestSentDoc, 'Where it was sent, masked.')
  sendTest(
    @Param('channel') channel: string,
    @Param('key') key: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<{ sentTo: string }> {
    return this.templates.sendTest(channel, key, admin, requestContext(request));
  }

  @Get('deliveries')
  @view(
    'Delivery log',
    'Every email, push and in-app message of the last 30 days, newest first, with why it was skipped or failed. Never the content. `search` matches the message name, msg_…, a person’s name or usr_….',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, DeliveryPageDoc, 'The page and today’s counts.')
  listDeliveries(@Query() query: DeliveriesQueryDto): Promise<DeliveryPage> {
    return this.deliveries.list(query);
  }

  @Get('deliveries/:id')
  @view('Get a delivery', 'One row of the log and why it was sent.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, DeliveryDetailDoc, 'The delivery.')
  getDelivery(@Param('id') id: string): Promise<DeliveryDetail> {
    return this.deliveries.detail(id);
  }

  @Post('deliveries/:id/send-again')
  @HttpCode(HttpStatus.ACCEPTED)
  @change(
    'Send again',
    'Queues a failed email or push notification again on the same row (status sending). The person’s settings are checked again.',
    E.notFound,
    E.notResendable,
    E.queueUnavailable,
  )
  @ApiDataResponse(HttpStatus.ACCEPTED, DeliveryDoc, 'The delivery, now sending.')
  sendAgain(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<DeliveryItem> {
    return this.deliveries.sendAgain(id, admin, requestContext(request));
  }

  @Get('announcements')
  @view(
    'Announcements',
    'Announcements sent to every candidate, newest first, with how many in-app notices were created and the push and email results from the delivery log (30 days). Also how many active candidates one would reach now, whether push is set up, and when the next one may be sent (one every 10 minutes).',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AnnouncementPageDoc, 'The page.')
  listAnnouncements(@Query() query: AnnouncementsQueryDto): Promise<AnnouncementPage> {
    return this.announcements.list(query.page ?? 1, query.pageSize ?? RULES.adminDefaultPageSize);
  }

  @Post('announcements')
  @announce(
    'Start an announcement',
    'Saves the title (50 characters at most) and message (120 at most, the push limits) and the channels (in-app always; push and email optional), and emails a 6-digit code to the signed-in administrator. Nothing is sent until the code is confirmed.',
    E.validation,
    E.announcementTooSoon,
  )
  @ApiDataResponse(HttpStatus.CREATED, AnnouncementChallengeDoc, 'The code was emailed.')
  startAnnouncement(
    @Body() body: CreateAnnouncementDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AnnouncementChallenge> {
    return this.announcements.start(admin, body, requestContext(request));
  }

  @Post('announcements/:challengeId/resend-code')
  @HttpCode(HttpStatus.OK)
  @announce(
    'Email the announcement code again',
    'A new code replaces the old one (3 resends at most).',
    E.resendTooSoon,
    E.challengeExpired,
  )
  @ApiDataResponse(HttpStatus.OK, AnnouncementChallengeDoc, 'A new code was emailed.')
  resendAnnouncementCode(
    @Param('challengeId') challengeId: string,
    @CurrentAdministrator() admin: Admin,
  ): Promise<AnnouncementChallenge> {
    return this.announcements.resend(admin, challengeId);
  }

  @Post('announcements/:challengeId/confirm')
  @HttpCode(HttpStatus.ACCEPTED)
  @announce(
    'Send the announcement',
    'Checks the code, then the worker sends it in batches to every active candidate: the in-app notice always; push and email when chosen, following each person’s settings and quiet hours. Suspended, blocked and closed accounts get nothing. Audited.',
    E.validation,
    E.codeIncorrect,
    E.codeExpired,
    E.challengeExpired,
    E.accountLocked,
    E.announcementTooSoon,
    E.queueUnavailable,
  )
  @ApiDataResponse(HttpStatus.ACCEPTED, AnnouncementDoc, 'Queued.')
  confirmAnnouncement(
    @Param('challengeId') challengeId: string,
    @Body() body: AnnouncementCodeDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<AnnouncementView> {
    return this.announcements.confirm(admin, challengeId, body.code, requestContext(request));
  }

  @Get('reminder-rules')
  @view(
    'Reminder rules',
    'Session reminders, inactivity messages and billing (not live, never sent), with who changed them last.',
  )
  @ApiDataResponse(HttpStatus.OK, ReminderRulesDoc, 'The rules.')
  getRules(): Promise<ReminderRulesView> {
    return this.rules.get();
  }

  @Put('reminder-rules/:key')
  @change(
    'Change a reminder rule',
    '`session`, `inactivity` or `billing`. A reason is required for session. New session timings apply to sessions booked or moved from now on.',
    E.validation,
    E.reminderOrder,
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, ReminderRulesDoc, 'The rules.')
  updateRule(
    @Param('key') key: string,
    @Body() body: UpdateReminderRuleDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<ReminderRulesView> {
    return this.rules.update(key, body, admin, requestContext(request));
  }
}
