import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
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
import { ADMIN_MODERATION_DOC_ERRORS as E } from './admin-moderation.docs';
import {
  AdminModerationAccessService,
  type ReportedMessagesView,
} from './admin-moderation-access.service';
import { AdminModerationActionsService } from './admin-moderation-actions.service';
import {
  AdminModerationBlocksService,
  type BlockRow,
  type BlocksSummary,
  type SeveralRow,
} from './admin-moderation-blocks.service';
import {
  AdminModerationChallengesService,
  type ChallengeView,
} from './admin-moderation-challenges.service';
import {
  AdminModerationHistoryService,
  type AppealRow,
  type HistoryDecision,
  type HistorySummary,
  type UserModerationView,
} from './admin-moderation-history.service';
import {
  AdminModerationQueueService,
  type CaseDetail,
  type CasePage,
  type ModerationSummary,
} from './admin-moderation-queue.service';
import type { AdminRef, CaseRow, Paged } from './admin-moderation-views';
import {
  AdminReportDto,
  AnswerAppealDto,
  AppealsQueryDto,
  AssignDto,
  BlocksQueryDto,
  CasesQueryDto,
  CodeDto,
  DecisionDto,
  DecisionsQueryDto,
  EscalateDto,
  MessageAccessDto,
  SendBackDto,
} from './dto/admin-moderation.dto';
import {
  AppealPageDoc,
  AppealRowDoc,
  BLOCK_ROW_DOCS,
  BlocksPageDoc,
  BlocksSummaryDoc,
  CaseDetailDoc,
  CasePageDoc,
  CaseRowDoc,
  ChallengeDoc,
  ChallengeWrapDoc,
  ConfirmResultDoc,
  DecisionPageDoc,
  HistorySummaryDoc,
  ModAdminRefDoc,
  ModerationSummaryDoc,
  ReportedMessagesDoc,
  UserModerationDoc,
} from './dto/admin-moderation.responses';

type Admin = AuthenticatedAdministrator;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const ID = ApiParam({ name: 'id', example: EXAMPLE_ID });

const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('moderation.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

const manage = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('moderation.view', 'moderation.manage'),
    ApiOperation({ summary, description: `${description} Audited.` }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.validation, ...errors),
  );

const CODE_ERRORS = [E.codeIncorrect, E.codeExpired, E.challengeExpired, E.accountLocked] as const;

/**
 * Sidebar › Moderation: the Queue, the Case page (evidence, decision, escalation, history),
 * private messages, Blocks, and History with appeals, plus the Moderation tab of a user's
 * profile. Reading needs moderation.view; changes need moderation.manage; reading reported
 * private messages needs moderation.messages. Reporters are never named. Blocks by candidates
 * alert the queue too (a block signal on the person's case); who blocked is never named.
 */
@ApiTags('Admin moderation')
@ApiBearerAuth('accessToken')
@ApiExtraModels(...BLOCK_ROW_DOCS)
@Controller({ path: 'admin', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminModerationController {
  constructor(
    private readonly queue: AdminModerationQueueService,
    private readonly actions: AdminModerationActionsService,
    private readonly challenges: AdminModerationChallengesService,
    private readonly access: AdminModerationAccessService,
    private readonly blocks: AdminModerationBlocksService,
    private readonly history: AdminModerationHistoryService,
  ) {}

  @Get('moderation/summary')
  @view(
    'Moderation summary',
    'Open reports (the sidebar badge), mine, not assigned, overdue and appeals waiting.',
  )
  @ApiDataResponse(HttpStatus.OK, ModerationSummaryDoc, 'The counts.')
  summary(@CurrentAdministrator() admin: Admin): Promise<ModerationSummary> {
    return this.queue.summary(admin);
  }

  @Get('moderation/cases')
  @view(
    'Queue',
    'Open reports put overdue and escalated first, then severity, then the soonest due; closed ones newest first. q matches the number, the person’s name, email or short id. Cases include blocks by candidates: `blocksCount`, `repeatedBlocks`, and the reason `blocked` when only blocks brought the case in.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, CasePageDoc, 'The page.')
  cases(@CurrentAdministrator() admin: Admin, @Query() query: CasesQueryDto): Promise<CasePage> {
    return this.queue.list(admin, query);
  }

  @Get('moderation/assignees')
  @view('People who can take reports', 'Active administrators holding moderation.manage.')
  @ApiDataListResponse(HttpStatus.OK, ModAdminRefDoc, 'The administrators.')
  assignees(): Promise<AdminRef[]> {
    return this.queue.assignees();
  }

  @Get('moderation/cases/:id')
  @ID
  @view(
    'A report',
    'The case with reports and blocks (never who sent or made them), evidence, decision and history. `blocks` lists each block filed on the case with where it happened and when it was unblocked, if it was.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, CaseDetailDoc, 'The case.')
  detail(@CurrentAdministrator() admin: Admin, @Param('id') id: string): Promise<CaseDetail> {
    return this.queue.detail(admin, id);
  }

  @Post('moderation/cases/:id/assign')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage(
    'Assign',
    'Gives the report to someone who can manage Moderation; a new report moves to under review.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, CaseDetailDoc, 'The case.')
  assign(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: AssignDto,
    @Req() request: FastifyRequest,
  ): Promise<CaseDetail> {
    return this.actions.assign(admin, id, body.administratorId, requestContext(request));
  }

  @Post('moderation/cases/:id/escalate')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage('Escalate', 'Asks a Super Admin to decide.', E.notFound, E.invalidState)
  @ApiDataResponse(HttpStatus.OK, CaseDetailDoc, 'The case.')
  escalate(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: EscalateDto,
    @Req() request: FastifyRequest,
  ): Promise<CaseDetail> {
    return this.actions.escalate(admin, id, body.reason, requestContext(request));
  }

  @Post('moderation/cases/:id/send-back')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage(
    'Send back',
    'Super Admin only: returns an escalated report with advice.',
    E.notFound,
    E.invalidState,
    E.notAllowed,
  )
  @ApiDataResponse(HttpStatus.OK, CaseDetailDoc, 'The case.')
  sendBack(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: SendBackDto,
    @Req() request: FastifyRequest,
  ): Promise<CaseDetail> {
    return this.actions.sendBack(admin, id, body.advice, requestContext(request));
  }

  @Post('moderation/cases/:id/decision')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage(
    'Decide',
    'Dismiss (closes the report) and warn save at once and return the case. Restrict, suspend and block email the administrator a code and return `{ challenge }`; confirm it to carry out the decision. The person sees only the outcome and reason category.',
    E.notFound,
    E.invalidState,
    E.notAllowed,
    E.alreadyDecided,
  )
  @ApiDataResponse(
    HttpStatus.OK,
    CaseDetailDoc,
    'The case, or `{ challenge }` (see ChallengeWrapDoc).',
  )
  @ApiExtraModels(ChallengeWrapDoc)
  decide(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: DecisionDto,
    @Req() request: FastifyRequest,
  ): Promise<CaseDetail | { challenge: ChallengeView }> {
    return this.actions.decide(admin, id, body, requestContext(request));
  }

  @Post('moderation/challenges/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ID
  @RequirePermissions('moderation.view')
  @ApiOperation({
    summary: 'Confirm with the code',
    description:
      'Carries out the decision (returns `{ case }`) or opens the private messages (returns `{ access }`). Only the administrator who asked can confirm. Too many wrong codes lock them out. Audited.',
  })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.invalidState,
    E.alreadyDecided,
    E.notAllowed,
    ...CODE_ERRORS,
  )
  @ApiDataResponse(HttpStatus.OK, ConfirmResultDoc, 'Done.')
  confirm(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: CodeDto,
    @Req() request: FastifyRequest,
  ) {
    return this.actions.confirm(admin, id, body.code, requestContext(request));
  }

  @Post('moderation/challenges/:id/resend')
  @HttpCode(HttpStatus.OK)
  @ID
  @RequirePermissions('moderation.view')
  @ApiOperation({
    summary: 'Send the code again',
    description: 'After the cooldown, at most 3 times.',
  })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.challengeExpired,
    E.resendTooSoon,
    E.accountLocked,
  )
  @ApiDataResponse(HttpStatus.OK, ChallengeDoc, 'The new code times.')
  resend(@CurrentAdministrator() admin: Admin, @Param('id') id: string): Promise<ChallengeView> {
    return this.challenges.resend(admin, id);
  }

  @Post('moderation/cases/:id/close')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage(
    'Close',
    'Closes a decided report and tells the people who reported it.',
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, CaseDetailDoc, 'The case.')
  close(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ): Promise<CaseDetail> {
    return this.actions.close(admin, id, requestContext(request));
  }

  @Post('moderation/cases/:id/message-access')
  @HttpCode(HttpStatus.OK)
  @ID
  @RequirePermissions('moderation.view', 'moderation.messages')
  @ApiOperation({
    summary: 'Ask to read the reported messages',
    description:
      'Needs a reason. Emails the administrator a code; confirming it opens 30 minutes of access to only this report’s messages, and emails every other Super Admin. Audited.',
  })
  @ApiErrorResponses(
    E.unauthenticated,
    E.forbidden,
    E.rateLimited,
    E.validation,
    E.notFound,
    E.invalidState,
  )
  @ApiDataResponse(HttpStatus.OK, ChallengeWrapDoc, 'The code was sent.')
  requestAccess(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: MessageAccessDto,
    @Req() request: FastifyRequest,
  ): Promise<{ challenge: ChallengeView }> {
    return this.access.request(admin, id, body.reason, requestContext(request));
  }

  @Get('moderation/cases/:id/messages')
  @ID
  @RequirePermissions('moderation.view', 'moderation.messages')
  @ApiOperation({
    summary: 'The reported messages',
    description: 'Only this report’s messages, oldest first, while access lasts.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound, E.accessRequired)
  @ApiDataResponse(HttpStatus.OK, ReportedMessagesDoc, 'The messages.')
  messages(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
  ): Promise<ReportedMessagesView> {
    return this.access.messages(admin, id);
  }

  @Delete('moderation/cases/:id/message-access')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ID
  @RequirePermissions('moderation.view', 'moderation.messages')
  @ApiOperation({ summary: 'Stop reading', description: 'Ends the access early. Audited.' })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound)
  @ApiNoContentResponse({ description: 'Ended.' })
  async endAccess(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.access.end(admin, id, requestContext(request));
  }

  @Get('moderation/blocks/summary')
  @view('Blocks summary', 'All blocks, blocks in the last 7 days, and people blocked by 3 or more.')
  @ApiDataResponse(HttpStatus.OK, BlocksSummaryDoc, 'The counts.')
  blocksSummary(): Promise<BlocksSummary> {
    return this.blocks.summary();
  }

  @Get('moderation/blocks')
  @view(
    'Blocks',
    'tab=several: people blocked by 3 or more, most blocked first. tab=all: every block, newest first. q matches a name, email or short id.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, BlocksPageDoc, 'The page.')
  blockList(@Query() query: BlocksQueryDto): Promise<Paged<SeveralRow> | Paged<BlockRow>> {
    return (query.tab ?? 'several') === 'all' ? this.blocks.all(query) : this.blocks.several(query);
  }

  @Post('moderation/blocks/report')
  @HttpCode(HttpStatus.CREATED)
  @manage(
    'Open a report',
    'Opens a report about the person (source "admin"), or adds to their open user report.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.CREATED, CaseRowDoc, 'The report.')
  openReport(
    @CurrentAdministrator() admin: Admin,
    @Body() body: AdminReportDto,
    @Req() request: FastifyRequest,
  ): Promise<CaseRow> {
    return this.blocks.report(admin, body, requestContext(request));
  }

  @Get('moderation/history/summary')
  @view(
    'History summary',
    'Decisions, decisions in the last 7 days, how often appeals changed one, and appeals waiting.',
  )
  @ApiDataResponse(HttpStatus.OK, HistorySummaryDoc, 'The counts.')
  historySummary(): Promise<HistorySummary> {
    return this.history.summary();
  }

  @Get('moderation/history/decisions')
  @view(
    'Decisions',
    'Every decision, dismissals included, newest first. q matches the person or the report number.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, DecisionPageDoc, 'The page.')
  decisions(@Query() query: DecisionsQueryDto): Promise<Paged<HistoryDecision>> {
    return this.history.decisions(query);
  }

  @Get('moderation/history/appeals')
  @view(
    'Appeals',
    'Waiting first, then newest. q matches the person, the report or the appeal number.',
    E.validation,
  )
  @ApiDataResponse(HttpStatus.OK, AppealPageDoc, 'The page.')
  appeals(
    @CurrentAdministrator() admin: Admin,
    @Query() query: AppealsQueryDto,
  ): Promise<Paged<AppealRow>> {
    return this.history.appeals(admin, query);
  }

  @Post('moderation/history/appeals/:id/answer')
  @HttpCode(HttpStatus.OK)
  @ID
  @manage(
    'Answer an appeal',
    'Keep or change the decision. Must be someone other than the administrator who decided. Changing it lifts what it did and emails the person.',
    E.notFound,
    E.invalidState,
    E.notAllowed,
  )
  @ApiDataResponse(HttpStatus.OK, AppealRowDoc, 'The appeal.')
  answer(
    @CurrentAdministrator() admin: Admin,
    @Param('id') id: string,
    @Body() body: AnswerAppealDto,
    @Req() request: FastifyRequest,
  ): Promise<AppealRow> {
    return this.history.answer(admin, id, body, requestContext(request));
  }

  @Get('users/:id/moderation')
  @ID
  @RequirePermissions('users.view', 'moderation.view')
  @ApiOperation({
    summary: 'A candidate’s moderation',
    description:
      'Reports about them (latest 20), decisions, any messaging restriction, how many people blocked them and how many reports they sent. Read only.',
  })
  @ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, E.notFound)
  @ApiDataResponse(HttpStatus.OK, UserModerationDoc, 'Their moderation.')
  userModeration(@Param('id') id: string): Promise<UserModerationView> {
    return this.history.userModeration(id);
  }
}
