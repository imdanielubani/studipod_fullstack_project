import { Injectable } from '@nestjs/common';
import { countWaitingFirstReply } from './support-waiting';
import { PrismaService } from '../../../database/prisma.service';
import {
  AdministratorStatus,
  SupportTicketPriority,
  SupportTicketStatus,
  type Prisma,
} from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  REPLY_TARGET_MS,
  SUPPORT_THREAD_RULES,
  UNRESOLVED_STATUSES,
} from '../../support/support-tickets';
import { fullName } from '../users/admin-users-present';
import { AGENT_PERMISSION } from './admin-support-actions.service';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface SupportAgentView {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly photoUrl: string | null;
  readonly jobTitle: string | null;
  readonly isYou: boolean;
  readonly roles: string[];
  readonly open: number;
  readonly awaitingCandidate: number;
  readonly resolvedLast7Days: number;
  readonly lastActiveAt: string | null;
}

export interface SupportAgentsView {
  readonly items: SupportAgentView[];
  readonly capacity: number;
  readonly unassigned: number;
}

export interface SupportSummaryView {
  readonly open: number;
  readonly awaitingCandidate: number;
  readonly unassigned: number;
  readonly mine: number;
  readonly waitingFirstReply: number;
  readonly overdue: number;
}

const UNRESOLVED: Prisma.SupportTicketWhereInput = { status: { in: [...UNRESOLVED_STATUSES] } };
const AWAITING_FIRST_REPLY: Prisma.SupportTicketWhereInput = {
  status: SupportTicketStatus.OPEN,
  firstRespondedAt: null,
};

/** Open tickets with no first reply, past their priority's reply target. */
function overdueWhere(now: Date): Prisma.SupportTicketWhereInput {
  return {
    ...AWAITING_FIRST_REPLY,
    OR: Object.values(SupportTicketPriority).map((priority) => ({
      priority,
      createdAt: { lt: new Date(now.getTime() - REPLY_TARGET_MS[priority]) },
    })),
  };
}

/** Support › Support agents, and the counts behind the sidebar badge. */
@Injectable()
export class AdminSupportAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  /** Active administrators whose role lets them answer tickets, with their workload. */
  async agents(admin: AuthenticatedAdministrator, now = new Date()): Promise<SupportAgentsView> {
    const people = await this.prisma.administrator.findMany({
      where: {
        status: AdministratorStatus.ACTIVE,
        roles: {
          some: { role: { permissions: { some: { permission: { key: AGENT_PERMISSION } } } } },
        },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        photoKey: true,
        jobTitle: true,
        lastActiveAt: true,
        roles: { select: { role: { select: { name: true } } } },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    const ids = people.map((person) => person.id);
    const [byStatus, resolved, unassigned] = await Promise.all([
      this.prisma.supportTicket.groupBy({
        by: ['assignedToId', 'status'],
        where: { assignedToId: { in: ids }, ...UNRESOLVED },
        _count: { _all: true },
      }),
      this.prisma.supportTicket.groupBy({
        by: ['assignedToId'],
        where: {
          assignedToId: { in: ids },
          resolvedAt: { gte: new Date(now.getTime() - WEEK_MS) },
        },
        _count: { _all: true },
      }),
      this.prisma.supportTicket.count({ where: { ...UNRESOLVED, assignedToId: null } }),
    ]);
    const count = (id: string, status: SupportTicketStatus): number =>
      byStatus.find((row) => row.assignedToId === id && row.status === status)?._count._all ?? 0;
    return {
      items: people.map((person) => ({
        id: person.id,
        name: fullName(person.firstName, person.lastName),
        email: person.email,
        photoUrl: this.storage.publicUrlOrNull(person.photoKey),
        jobTitle: person.jobTitle,
        isYou: person.id === admin.id,
        roles: person.roles.map((link) => link.role.name),
        open: count(person.id, SupportTicketStatus.OPEN),
        awaitingCandidate: count(person.id, SupportTicketStatus.AWAITING_CANDIDATE),
        resolvedLast7Days: resolved.find((row) => row.assignedToId === person.id)?._count._all ?? 0,
        lastActiveAt: person.lastActiveAt?.toISOString() ?? null,
      })),
      capacity: SUPPORT_THREAD_RULES.agentCapacity,
      unassigned,
    };
  }

  /**
   * Counts for the sidebar badge and the Tickets page. `waitingFirstReply` is the same
   * number as the dashboard's Pending tickets: open, not answered yet and not assigned.
   */
  async summary(admin: AuthenticatedAdministrator, now = new Date()): Promise<SupportSummaryView> {
    const ticket = this.prisma.supportTicket;
    const [open, awaitingCandidate, unassigned, mine, waitingFirstReply, overdue] =
      await Promise.all([
        ticket.count({ where: { status: SupportTicketStatus.OPEN } }),
        ticket.count({ where: { status: SupportTicketStatus.AWAITING_CANDIDATE } }),
        ticket.count({ where: { ...UNRESOLVED, assignedToId: null } }),
        ticket.count({ where: { ...UNRESOLVED, assignedToId: admin.id } }),
        countWaitingFirstReply(this.prisma),
        ticket.count({ where: overdueWhere(now) }),
      ]);
    return { open, awaitingCandidate, unassigned, mine, waitingFirstReply, overdue };
  }
}
