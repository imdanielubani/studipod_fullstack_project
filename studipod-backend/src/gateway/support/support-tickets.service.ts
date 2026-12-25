import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import {
  SupportTicketEventKind,
  SupportTicketMessageKind,
  SupportTicketStatus,
} from '../../database/prisma/generated/client';
import { isUuid } from '../../modules/authentication/admin/account/uuid';
import { candidateCanReply, TOPIC_TO_DB } from '../../modules/support/support-tickets';
import type { CreateSupportTicketDto } from './dto/support.dto';
import { SUPPORT_RULES } from './support.constants';
import { SUPPORT_DOC_ERRORS as E } from './support.docs';
import {
  CANDIDATE_THREAD_SELECT,
  CANDIDATE_TICKET_SELECT,
  ticketDetailView,
  ticketView,
  type SupportTicketDetailView,
  type SupportTicketView,
} from './support-views';

export type { SupportTicketDetailView, SupportTicketView } from './support-views';

const fromDoc = (error: { status: number; code: string; message: string }) =>
  new ApiException({ status: error.status, code: error.code, message: error.message });

export const supportNotFound = (): ApiException => fromDoc(E.notFound);

const FINISHED: readonly SupportTicketStatus[] = [
  SupportTicketStatus.RESOLVED,
  SupportTicketStatus.CLOSED,
];

/**
 * Tickets a candidate sends from Help › Contact support, and the conversation with the
 * support team that follows. Internal notes of the team are never read here.
 */
@Injectable()
export class SupportTicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AdminAlerts,
  ) {}

  async create(
    userId: string,
    input: CreateSupportTicketDto,
    userAgent: string | null,
  ): Promise<SupportTicketView> {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        topic: TOPIC_TO_DB[input.topic],
        subject: input.subject,
        message: input.message,
        relatedSession: input.relatedSession ? input.relatedSession : null,
        deviceDetails: input.includeDeviceDetails && userAgent ? userAgent.slice(0, 512) : null,
      },
      select: CANDIDATE_TICKET_SELECT,
    });
    await this.alerts.ticketCreated(ticket.id);
    return ticketView(ticket, false);
  }

  async list(userId: string): Promise<SupportTicketView[]> {
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: SUPPORT_RULES.listLimit,
      select: CANDIDATE_TICKET_SELECT,
    });
    return tickets.map((ticket) => ticketView(ticket, ticket.screenshot !== null));
  }

  /** How many tickets have a support reply the candidate hasn't opened. */
  async summary(userId: string): Promise<{ unread: number }> {
    const fields = this.prisma.supportTicket.fields;
    const unread = await this.prisma.supportTicket.count({
      where: {
        userId,
        lastAgentReplyAt: { not: null },
        OR: [{ candidateReadAt: null }, { lastAgentReplyAt: { gt: fields.candidateReadAt } }],
      },
    });
    return { unread };
  }

  /** The ticket and its conversation. Opening it marks support's replies read. */
  async detail(
    userId: string,
    ticketId: string,
    now = new Date(),
  ): Promise<SupportTicketDetailView> {
    const ticket = await this.findOwn(userId, ticketId);
    const isUnread =
      ticket.lastAgentReplyAt !== null &&
      (ticket.candidateReadAt === null || ticket.lastAgentReplyAt > ticket.candidateReadAt);
    if (isUnread) {
      await this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { candidateReadAt: now },
        select: { id: true },
      });
    }
    return ticketDetailView(
      { ...ticket, candidateReadAt: isUnread ? now : ticket.candidateReadAt },
      ticket.screenshot !== null,
      ticket.candidateName,
      ticket.messages,
      now,
    );
  }

  /**
   * The candidate answers. The ticket goes back to support (open); a resolved or closed
   * ticket reopens if it was finished less than 7 days ago, otherwise it stays locked.
   */
  async reply(
    userId: string,
    ticketId: string,
    message: string,
    now = new Date(),
  ): Promise<SupportTicketDetailView> {
    const ticket = await this.findOwn(userId, ticketId);
    if (!candidateCanReply(ticket, now)) throw fromDoc(E.ticketLocked);
    const reopening = FINISHED.includes(ticket.status);
    await this.prisma.$transaction(async (tx) => {
      await tx.supportTicketMessage.create({
        data: { ticketId: ticket.id, kind: SupportTicketMessageKind.CANDIDATE, body: message },
      });
      await tx.supportTicketEvent.create({
        data: reopening
          ? { ticketId: ticket.id, kind: SupportTicketEventKind.REOPENED, fromValue: ticket.status }
          : { ticketId: ticket.id, kind: SupportTicketEventKind.CANDIDATE_REPLIED },
      });
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: SupportTicketStatus.OPEN,
          ...(reopening ? { resolvedAt: null, closedAt: null } : {}),
          // Still waiting on an earlier message: the wait started then.
          ...(ticket.status === SupportTicketStatus.OPEN ? {} : { waitingSince: now }),
          lastActivityAt: now,
          candidateReadAt: now,
        },
      });
    });
    return this.detail(userId, ticket.id, now);
  }

  /** The candidate closes their own ticket. Closing a closed ticket changes nothing. */
  async close(
    userId: string,
    ticketId: string,
    now = new Date(),
  ): Promise<SupportTicketDetailView> {
    const ticket = await this.findOwn(userId, ticketId);
    if (ticket.status !== SupportTicketStatus.CLOSED) {
      await this.prisma.$transaction([
        this.prisma.supportTicket.update({
          where: { id: ticket.id },
          data: {
            status: SupportTicketStatus.CLOSED,
            closedAt: now,
            waitingSince: null,
            lastActivityAt: now,
          },
        }),
        this.prisma.supportTicketEvent.create({
          data: {
            ticketId: ticket.id,
            kind: SupportTicketEventKind.CLOSED_BY_CANDIDATE,
            fromValue: ticket.status,
            toValue: SupportTicketStatus.CLOSED,
          },
        }),
      ]);
    }
    await this.alerts.supportChanged();
    return this.detail(userId, ticket.id, now);
  }

  private async findOwn(userId: string, ticketId: string) {
    if (!isUuid(ticketId)) throw supportNotFound();
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
      select: {
        ...CANDIDATE_TICKET_SELECT,
        user: { select: { firstName: true, lastName: true } },
        messages: CANDIDATE_THREAD_SELECT,
      },
    });
    if (!ticket) throw supportNotFound();
    const candidateName = `${ticket.user.firstName} ${ticket.user.lastName}`.trim();
    return { ...ticket, candidateName };
  }
}
