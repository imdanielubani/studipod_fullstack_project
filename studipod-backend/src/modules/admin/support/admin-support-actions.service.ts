import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdministratorStatus,
  AuditOutcome,
  SupportTicketEventKind,
  SupportTicketMessageKind,
  SupportTicketStatus,
  type Prisma,
} from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { SupportNotices } from '../../support/support-notices.service';
import {
  PRIORITY_FROM_DB,
  PRIORITY_TO_DB,
  STATUS_FROM_DB,
  STATUS_TO_DB,
  TOPIC_FROM_DB,
  TOPIC_TO_DB,
  ticketReference,
} from '../../support/support-tickets';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { AdminAlerts } from '../bell/admin-alerts.service';
import { fullName } from '../users/admin-users-present';
import { ADMIN_SUPPORT_AUDIT as AUDIT } from './admin-support.constants';
import { invalidAssignee, nothingToChange, ticketNotFound } from './admin-support.errors';
import { AdminSupportTicketsService } from './admin-support-tickets.service';
import type { AdminTicketDetail } from './admin-support-views';
import type { AdminTicketUpdateDto } from './dto/admin-support.dto';

type Admin = AuthenticatedAdministrator;
type Tx = Prisma.TransactionClient;

/** The permission that makes an administrator a support agent (who can be assigned tickets). */
export const AGENT_PERMISSION = 'tickets.reply';

const TICKET_SELECT = {
  id: true,
  number: true,
  subject: true,
  userId: true,
  status: true,
  priority: true,
  topic: true,
  firstRespondedAt: true,
  waitingSince: true,
  assignedTo: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.SupportTicketSelect;

type Ticket = Prisma.SupportTicketGetPayload<{ select: typeof TICKET_SELECT }>;

/** The fields that change with the status, so the list, the waiting time and reopening agree. */
function statusFields(
  ticket: Ticket,
  status: SupportTicketStatus,
  now: Date,
): Prisma.SupportTicketUpdateInput {
  switch (status) {
    case SupportTicketStatus.RESOLVED:
      return { status, resolvedAt: now, closedAt: null, waitingSince: null };
    case SupportTicketStatus.CLOSED:
      return { status, closedAt: now, waitingSince: null };
    case SupportTicketStatus.OPEN:
      return {
        status,
        resolvedAt: null,
        closedAt: null,
        waitingSince: ticket.status === SupportTicketStatus.OPEN ? ticket.waitingSince : now,
      };
    default:
      return { status, resolvedAt: null, closedAt: null, waitingSince: null };
  }
}

const nameOf = (admin: { firstName: string; lastName: string }): string =>
  fullName(admin.firstName, admin.lastName).slice(0, 120);

/**
 * What support agents do on a ticket: reply to the candidate (in-app and email), add an
 * internal note, assign it and change its status, priority or category. Each change is
 * written to the ticket's history and the audit log.
 */
@Injectable()
export class AdminSupportActions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: AdminSupportTicketsService,
    private readonly audit: AuditLogService,
    private readonly notices: SupportNotices,
    private readonly alerts: AdminAlerts,
  ) {}

  /** The candidate is told. The ticket waits on them, or is resolved ("Reply and resolve"). */
  async reply(
    admin: Admin,
    ticketId: string,
    message: string,
    resolve: boolean,
    context: RequestContext,
  ): Promise<AdminTicketDetail> {
    const ticket = await this.find(ticketId);
    const now = new Date();
    const status = resolve ? SupportTicketStatus.RESOLVED : SupportTicketStatus.AWAITING_CANDIDATE;
    await this.prisma.$transaction(async (tx) => {
      await tx.supportTicketMessage.create({
        data: {
          ticketId,
          kind: SupportTicketMessageKind.AGENT,
          administratorId: admin.id,
          body: message,
        },
      });
      await this.event(tx, admin, ticketId, SupportTicketEventKind.REPLIED);
      if (ticket.status !== status) {
        await this.event(tx, admin, ticketId, SupportTicketEventKind.STATUS, ticket.status, status);
      }
      await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          ...statusFields(ticket, status, now),
          firstRespondedAt: ticket.firstRespondedAt ?? now,
          lastAgentReplyAt: now,
          lastActivityAt: now,
        },
      });
    });
    await this.record(admin, AUDIT.replied, ticket, context, { resolved: resolve });
    await this.notices.replied(ticket, message);
    return this.tickets.detail(ticketId);
  }

  /** Only administrators ever see notes; the candidate isn't told. */
  async note(
    admin: Admin,
    ticketId: string,
    note: string,
    context: RequestContext,
  ): Promise<AdminTicketDetail> {
    const ticket = await this.find(ticketId);
    await this.prisma.$transaction(async (tx) => {
      await tx.supportTicketMessage.create({
        data: {
          ticketId,
          kind: SupportTicketMessageKind.NOTE,
          administratorId: admin.id,
          body: note,
        },
      });
      await this.event(tx, admin, ticketId, SupportTicketEventKind.NOTE);
    });
    await this.record(admin, AUDIT.noteAdded, ticket, context);
    return this.tickets.detail(ticketId);
  }

  /** To an active support agent (tickets.reply), or nobody. The same person again changes nothing. */
  async assign(
    admin: Admin,
    ticketId: string,
    administratorId: string | null,
    context: RequestContext,
  ): Promise<AdminTicketDetail> {
    const ticket = await this.find(ticketId);
    const previous = ticket.assignedTo;
    if ((previous?.id ?? null) === administratorId) return this.tickets.detail(ticketId);
    const agent = administratorId ? await this.agent(administratorId) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.supportTicket.update({
        where: { id: ticketId },
        data: { assignedToId: agent?.id ?? null },
      });
      await this.event(
        tx,
        admin,
        ticketId,
        agent ? SupportTicketEventKind.ASSIGNED : SupportTicketEventKind.UNASSIGNED,
        previous ? nameOf(previous) : null,
        agent ? nameOf(agent) : null,
      );
    });
    await this.record(admin, agent ? AUDIT.assigned : AUDIT.unassigned, ticket, context, {
      from: previous?.id ?? null,
      to: agent?.id ?? null,
    });
    if (agent) await this.alerts.ticketAssigned(ticketId, agent.id, admin.id);
    return this.tickets.detail(ticketId);
  }

  /** Status, priority or category. Values that don't change are left alone. */
  async update(
    admin: Admin,
    ticketId: string,
    changes: AdminTicketUpdateDto,
    context: RequestContext,
  ): Promise<AdminTicketDetail> {
    if (!changes.status && !changes.priority && !changes.topic) throw nothingToChange();
    const ticket = await this.find(ticketId);
    const now = new Date();
    const status = changes.status ? STATUS_TO_DB[changes.status] : ticket.status;
    const priority = changes.priority ? PRIORITY_TO_DB[changes.priority] : ticket.priority;
    const topic = changes.topic ? TOPIC_TO_DB[changes.topic] : ticket.topic;
    const audits: Array<[string, Prisma.InputJsonObject]> = [];
    await this.prisma.$transaction(async (tx) => {
      let data: Prisma.SupportTicketUpdateInput = {};
      if (status !== ticket.status) {
        data = { ...data, ...statusFields(ticket, status, now), lastActivityAt: now };
        await this.event(tx, admin, ticketId, SupportTicketEventKind.STATUS, ticket.status, status);
        audits.push([
          AUDIT.statusChanged,
          { from: STATUS_FROM_DB[ticket.status], to: STATUS_FROM_DB[status] },
        ]);
      }
      if (priority !== ticket.priority) {
        data = { ...data, priority };
        await this.event(
          tx,
          admin,
          ticketId,
          SupportTicketEventKind.PRIORITY,
          ticket.priority,
          priority,
        );
        audits.push([
          AUDIT.priorityChanged,
          { from: PRIORITY_FROM_DB[ticket.priority], to: PRIORITY_FROM_DB[priority] },
        ]);
      }
      if (topic !== ticket.topic) {
        data = { ...data, topic };
        await this.event(tx, admin, ticketId, SupportTicketEventKind.TOPIC, ticket.topic, topic);
        audits.push([
          AUDIT.topicChanged,
          { from: TOPIC_FROM_DB[ticket.topic], to: TOPIC_FROM_DB[topic] },
        ]);
      }
      if (Object.keys(data).length > 0) {
        await tx.supportTicket.update({ where: { id: ticketId }, data });
      }
    });
    for (const [action, metadata] of audits) {
      await this.record(admin, action, ticket, context, metadata);
    }
    return this.tickets.detail(ticketId);
  }

  private async find(ticketId: string): Promise<Ticket> {
    if (!isUuid(ticketId)) throw ticketNotFound();
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: TICKET_SELECT,
    });
    if (!ticket) throw ticketNotFound();
    return ticket;
  }

  private async agent(administratorId: string) {
    const agent = await this.prisma.administrator.findFirst({
      where: {
        id: administratorId,
        status: AdministratorStatus.ACTIVE,
        roles: {
          some: { role: { permissions: { some: { permission: { key: AGENT_PERMISSION } } } } },
        },
      },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!agent) throw invalidAssignee();
    return agent;
  }

  private async event(
    tx: Tx,
    admin: Admin,
    ticketId: string,
    kind: SupportTicketEventKind,
    fromValue: string | null = null,
    toValue: string | null = null,
  ): Promise<void> {
    await tx.supportTicketEvent.create({
      data: { ticketId, kind, administratorId: admin.id, fromValue, toValue },
    });
  }

  private async record(
    admin: Admin,
    action: string,
    ticket: Ticket,
    context: RequestContext,
    extra: Prisma.InputJsonObject = {},
  ): Promise<void> {
    await this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { ticketId: ticket.id, reference: ticketReference(ticket.number), ...extra },
    });
    // Every recorded change can move the Support badge (first reply, status, assignee).
    await this.alerts.supportChanged();
  }
}
