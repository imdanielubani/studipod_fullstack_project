import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { SupportTicketStatus, type Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { findTicketScreenshot, type StoredScreenshot } from '../../support/support-screenshots';
import { PRIORITY_TO_DB, STATUS_TO_DB, TOPIC_TO_DB } from '../../support/support-tickets';
import { ADMIN_SUPPORT_RULES as RULES } from './admin-support.constants';
import { screenshotNotFound, ticketNotFound } from './admin-support.errors';
import {
  ADMIN_HISTORY_ARGS,
  ADMIN_THREAD_ARGS,
  ADMIN_TICKET_DETAIL_SELECT,
  ADMIN_TICKET_ROW_SELECT,
  ticketDetail,
  ticketRow,
  type AdminSupportContext,
  type AdminTicketDetail,
  type AdminTicketPage,
} from './admin-support-views';
import type { AdminTicketsQueryDto } from './dto/admin-support.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const TICKET_NUMBER = /^(?:tck-?)?(\d{1,9})$/i;

/** Ticket number, subject, or the candidate's name or email. */
function searchWhere(search: string): Prisma.SupportTicketWhereInput {
  const number = TICKET_NUMBER.exec(search)?.[1];
  const words = search.split(/\s+/).filter(Boolean);
  const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  return {
    OR: [
      ...(number ? [{ number: Number(number) }] : []),
      { subject: contains(search) },
      { user: { email: contains(search) } },
      {
        AND: words.map((word) => ({
          OR: [{ user: { firstName: contains(word) } }, { user: { lastName: contains(word) } }],
        })),
      },
    ],
  };
}

function assigneeWhere(assignee: string, adminId: string): Prisma.SupportTicketWhereInput {
  if (assignee === 'unassigned') return { assignedToId: null };
  return { assignedToId: assignee === 'me' ? adminId : assignee.toLowerCase() };
}

function createdWhere(from?: string, to?: string): Prisma.SupportTicketWhereInput {
  if (!from && !to) return {};
  return {
    createdAt: {
      ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
      ...(to ? { lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY_MS) } : {}),
    },
  };
}

/** Support › Tickets and the ticket page: reading only. Changes are in AdminSupportActions. */
@Injectable()
export class AdminSupportTicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  context(now = new Date()): AdminSupportContext {
    return { now, photoUrl: (key) => this.storage.publicUrlOrNull(key) };
  }

  async list(
    admin: AuthenticatedAdministrator,
    query: AdminTicketsQueryDto,
  ): Promise<AdminTicketPage> {
    const page = query.page ?? 1;
    const base: Prisma.SupportTicketWhereInput = {
      AND: [
        query.priority ? { priority: PRIORITY_TO_DB[query.priority] } : {},
        query.topic ? { topic: TOPIC_TO_DB[query.topic] } : {},
        query.assignee ? assigneeWhere(query.assignee, admin.id) : {},
        query.search ? searchWhere(query.search) : {},
        createdWhere(query.from, query.to),
      ],
    };
    const where: Prisma.SupportTicketWhereInput =
      query.status && query.status !== 'all'
        ? { AND: [base, { status: STATUS_TO_DB[query.status] }] }
        : base;
    const [rows, total, byStatus] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        select: ADMIN_TICKET_ROW_SELECT,
        orderBy: [{ lastActivityAt: 'desc' }, { number: 'desc' }],
        skip: (page - 1) * RULES.pageSize,
        take: RULES.pageSize,
      }),
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
    ]);
    const count = (status: SupportTicketStatus): number =>
      byStatus.find((row) => row.status === status)?._count._all ?? 0;
    const ctx = this.context();
    return {
      items: rows.map((row) => ticketRow(ctx, row)),
      total,
      page,
      pageSize: RULES.pageSize,
      counts: {
        all: byStatus.reduce((sum, row) => sum + row._count._all, 0),
        open: count(SupportTicketStatus.OPEN),
        awaitingCandidate: count(SupportTicketStatus.AWAITING_CANDIDATE),
        resolved: count(SupportTicketStatus.RESOLVED),
        closed: count(SupportTicketStatus.CLOSED),
      },
    };
  }

  async detail(ticketId: string): Promise<AdminTicketDetail> {
    if (!isUuid(ticketId)) throw ticketNotFound();
    const [ticket, thread, history] = await Promise.all([
      this.prisma.supportTicket.findUnique({
        where: { id: ticketId },
        select: ADMIN_TICKET_DETAIL_SELECT,
      }),
      this.prisma.supportTicketMessage.findMany({ where: { ticketId }, ...ADMIN_THREAD_ARGS }),
      this.prisma.supportTicketEvent.findMany({
        where: { ticketId },
        ...ADMIN_HISTORY_ARGS,
        take: RULES.historyLimit,
      }),
    ]);
    if (!ticket) throw ticketNotFound();
    return ticketDetail(this.context(), ticket, thread, history);
  }

  /** A screenshot on the ticket (the ticket id for the one sent with it). */
  async screenshot(ticketId: string, messageId: string): Promise<StoredScreenshot> {
    if (!isUuid(ticketId) || !isUuid(messageId)) throw ticketNotFound();
    const found = await findTicketScreenshot(this.prisma, ticketId, messageId);
    if (!found) throw screenshotNotFound();
    return found;
  }
}
