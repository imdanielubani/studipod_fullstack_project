import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { ModerationCase, Prisma } from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  MODERATION_AUDIT as AUDIT,
  caseNumber,
  fromDbEnum,
  type CaseStatus,
} from '../../moderation/moderation.constants';
import { needsCode } from '../../moderation/moderation-rules';
import { NotificationEvents } from '../../notifications/notification-events.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { fullName } from '../users/admin-users-present';
import {
  alreadyDecided,
  caseNotFound,
  invalidField,
  invalidState,
  notAllowed,
} from './admin-moderation.errors';
import { AdminModerationAccessService } from './admin-moderation-access.service';
import {
  AdminModerationChallengesService,
  type ChallengeView,
} from './admin-moderation-challenges.service';
import {
  AdminModerationEffectsService,
  type DecisionInput,
} from './admin-moderation-effects.service';
import {
  AdminModerationQueueService,
  isSuperAdmin,
  type CaseDetail,
} from './admin-moderation-queue.service';
import type { DecisionDto } from './dto/admin-moderation.dto';

/** Case changes: assign, escalate, send back, decide and close. Each is audited. */
@Injectable()
export class AdminModerationActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly queue: AdminModerationQueueService,
    private readonly effects: AdminModerationEffectsService,
    private readonly challenges: AdminModerationChallengesService,
    private readonly access: AdminModerationAccessService,
    private readonly events: NotificationEvents,
  ) {}

  /** The emailed code: carries out the decision, or opens the private messages. */
  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<{ case: CaseDetail } | { access: { expiresAt: string } }> {
    const challenge = await this.challenges.verify(admin, challengeId, code, context);
    const needed =
      challenge.purpose === 'MESSAGE_ACCESS' ? 'moderation.messages' : 'moderation.manage';
    if (!admin.permissions.includes(needed)) {
      throw notAllowed('You no longer have permission to do this.');
    }
    if (challenge.purpose === 'MESSAGE_ACCESS') {
      return this.access.grant(admin, challenge, context);
    }
    const input = challenge.payload as unknown as DecisionInput;
    const record = await this.checkDecision(admin, challenge.caseId, {
      kind: input.kind,
      days: input.days ?? undefined,
    });
    await this.effects.apply(admin, record, input, context);
    await this.events.moderationChanged();
    return { case: await this.queue.detail(admin, record.id) };
  }

  async assign(
    admin: AuthenticatedAdministrator,
    caseId: string,
    administratorId: string,
    context: RequestContext,
  ): Promise<CaseDetail> {
    const record = await this.find(caseId);
    if (statusOf(record) === 'closed') throw invalidState('This report is closed.');
    const target = await this.prisma.administrator.findFirst({
      where: {
        id: administratorId,
        status: 'ACTIVE',
        roles: {
          some: {
            role: { permissions: { some: { permission: { key: 'moderation.manage' } } } },
          },
        },
      },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!target) {
      throw invalidField(
        'administratorId',
        'not-moderator',
        'Choose someone who can manage Moderation.',
      );
    }
    const now = new Date();
    await this.prisma.moderationCase.update({
      where: { id: record.id },
      data: {
        assigneeId: target.id,
        ...(record.status === 'SUBMITTED' ? { status: 'UNDER_REVIEW' } : {}),
        events: {
          create: {
            kind: 'ASSIGNED',
            administratorId: admin.id,
            note: `Assigned to ${fullName(target.firstName, target.lastName)}`,
            createdAt: now,
          },
        },
      },
    });
    await this.record(admin, AUDIT.assigned, record, context, { assigneeId: target.id });
    await this.events.moderationChanged();
    return this.queue.detail(admin, record.id);
  }

  async escalate(
    admin: AuthenticatedAdministrator,
    caseId: string,
    reason: string,
    context: RequestContext,
  ): Promise<CaseDetail> {
    const record = await this.find(caseId);
    if (record.status !== 'SUBMITTED' && record.status !== 'UNDER_REVIEW') {
      throw invalidState('Only a report waiting for a decision can be escalated.');
    }
    const now = new Date();
    await this.prisma.moderationCase.update({
      where: { id: record.id },
      data: {
        status: 'ESCALATED',
        assigneeId: record.assigneeId ?? admin.id,
        escalatedAt: now,
        escalatedById: admin.id,
        escalationReason: reason,
        sentBackAt: null,
        sentBackById: null,
        sentBackAdvice: null,
        events: {
          create: { kind: 'ESCALATED', administratorId: admin.id, note: reason, createdAt: now },
        },
      },
    });
    await this.record(admin, AUDIT.escalated, record, context, { reason });
    await this.events.moderationChanged();
    return this.queue.detail(admin, record.id);
  }

  async sendBack(
    admin: AuthenticatedAdministrator,
    caseId: string,
    advice: string,
    context: RequestContext,
  ): Promise<CaseDetail> {
    const record = await this.find(caseId);
    if (record.status !== 'ESCALATED') throw invalidState('This report isn’t escalated.');
    if (!isSuperAdmin(admin))
      throw notAllowed('Only a Super Admin can send an escalated report back.');
    const now = new Date();
    await this.prisma.moderationCase.update({
      where: { id: record.id },
      data: {
        status: 'UNDER_REVIEW',
        sentBackAt: now,
        sentBackById: admin.id,
        sentBackAdvice: advice,
        events: {
          create: { kind: 'SENT_BACK', administratorId: admin.id, note: advice, createdAt: now },
        },
      },
    });
    await this.record(admin, AUDIT.sentBack, record, context, { advice });
    await this.events.moderationChanged();
    return this.queue.detail(admin, record.id);
  }

  /** Dismiss and warn save at once; restrict, suspend and block send a code first. */
  async decide(
    admin: AuthenticatedAdministrator,
    caseId: string,
    body: DecisionDto,
    context: RequestContext,
  ): Promise<CaseDetail | { challenge: ChallengeView }> {
    const record = await this.checkDecision(admin, caseId, body);
    const input = {
      kind: body.kind,
      reasonCategory: body.reasonCategory,
      note: body.note,
      days: body.kind === 'restrict' ? (body.days ?? null) : null,
    };
    if (needsCode(body.kind)) {
      const subject = await this.prisma.user.findUniqueOrThrow({
        where: { id: record.subjectId },
        select: { firstName: true, lastName: true },
      });
      const name = fullName(subject.firstName, subject.lastName);
      const phrase = `${VERB[body.kind]} ${name} on ${caseNumber(record.number)}`;
      const challenge = await this.challenges.start(
        admin,
        record.id,
        'DECISION',
        { ...input },
        phrase,
        context,
      );
      return { challenge };
    }
    await this.effects.apply(admin, record, input, context);
    await this.events.moderationChanged();
    return this.queue.detail(admin, record.id);
  }

  async close(
    admin: AuthenticatedAdministrator,
    caseId: string,
    context: RequestContext,
  ): Promise<CaseDetail> {
    const record = await this.find(caseId);
    if (record.status !== 'DECIDED') throw invalidState('Only a decided report can be closed.');
    const now = new Date();
    const { count } = await this.prisma.moderationCase.updateMany({
      where: { id: record.id, status: 'DECIDED' },
      data: { status: 'CLOSED', closedAt: now, closedById: admin.id },
    });
    if (count === 0) throw invalidState('Only a decided report can be closed.');
    await this.prisma.moderationCaseEvent.create({
      data: { caseId: record.id, kind: 'CLOSED', administratorId: admin.id, createdAt: now },
    });
    await this.record(admin, AUDIT.closed, record, context, {});
    const decision = await this.prisma.moderationDecision.findUnique({
      where: { caseId: record.id },
      select: { kind: true },
    });
    await this.effects.tellReporters(record.id, Boolean(decision && decision.kind !== 'DISMISS'));
    await this.events.moderationChanged();
    return this.queue.detail(admin, record.id);
  }

  /** Every check a decision needs, again at confirmation time. */
  async checkDecision(
    admin: AuthenticatedAdministrator,
    caseId: string,
    body: Pick<DecisionDto, 'kind' | 'days'>,
  ): Promise<ModerationCase> {
    const record = await this.find(caseId);
    if (body.kind !== 'restrict' && body.days !== undefined && body.days !== null) {
      throw invalidField('days', 'not-allowed', 'Only a restriction has a number of days.');
    }
    if (record.status === 'CLOSED') throw invalidState('This report is closed.');
    if (record.status === 'DECIDED') throw alreadyDecided();
    if (record.status === 'ESCALATED' && !isSuperAdmin(admin)) {
      throw notAllowed('Only a Super Admin can decide an escalated report.');
    }
    await this.effects.checkAccount(record.subjectId, body.kind);
    return record;
  }

  private async find(caseId: string): Promise<ModerationCase> {
    const record = isUuid(caseId)
      ? await this.prisma.moderationCase.findUnique({ where: { id: caseId } })
      : null;
    if (!record) throw caseNotFound();
    return record;
  }

  private record(
    admin: AuthenticatedAdministrator,
    action: string,
    record: ModerationCase,
    context: RequestContext,
    metadata: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: {
        caseId: record.id,
        case: caseNumber(record.number),
        userId: record.subjectId,
        ...metadata,
      },
    });
  }
}

const VERB = {
  restrict: 'restricting messages for',
  suspend: 'suspending',
  block: 'blocking',
  dismiss: 'dismissing',
  warn: 'warning',
} as const;

const statusOf = (record: ModerationCase): CaseStatus => fromDbEnum<CaseStatus>(record.status);
