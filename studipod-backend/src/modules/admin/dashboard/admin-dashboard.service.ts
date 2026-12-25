import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import {
  AuditOutcome,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  PRIORITY_FROM_DB,
  REPLY_TARGET_MS,
  TOPIC_FROM_DB,
  UNRESOLVED_STATUSES,
  isOverdue,
  ticketReference,
  type SupportPriority,
  type SupportTopic,
} from '../../support/support-tickets';
import {
  ACTIVITY_ACTION_PREFIXES,
  ACTIVITY_ACTIONS,
  describeActivity,
} from './activity-descriptions';
import { AdminBillingService } from '../billing/admin-billing.service';
import type { TransactionRowView } from '../billing/admin-billing.views';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const DASHBOARD_RULES = {
  /**
   * “Active now”: candidates whose app refreshed its session recently. The webapp
   * refreshes every 15 minutes while open, so 20 minutes allows for a late refresh.
   */
  activeNowWindowMs: 20 * MINUTE_MS,
  /** New registrations are counted over 30 days, compared with the 30 days before. */
  registrationWindowMs: 30 * DAY_MS,
  listSize: 4,
  pendingListSize: 3,
  /** Audit events read to find enough lines for the Activity log. */
  activityScan: 40,
} as const;

/** A figure the platform doesn’t record yet (video). */
export interface UntrackedView {
  readonly tracked: false;
}
const UNTRACKED: UntrackedView = { tracked: false };

export interface CountView {
  readonly tracked: true;
  readonly value: number;
}

export interface PendingTicketView {
  readonly id: string;
  readonly reference: string;
  readonly subject: string;
  readonly candidateName: string;
  readonly topic: SupportTopic;
  readonly priority: SupportPriority;
  readonly overdue: boolean;
  readonly createdAt: string;
}

export interface ActivityView {
  readonly id: string;
  readonly administrator: {
    readonly id: string | null;
    readonly name: string;
    /** Their profile photo; null when they have none or were removed. */
    readonly photoUrl: string | null;
  };
  readonly description: string;
  readonly createdAt: string;
}

/** What the dashboard shows. Parts the administrator’s role can’t open are left out. */
export interface DashboardView {
  readonly generatedAt: string;
  readonly now: {
    readonly activeNow?: CountView;
    readonly sessionsInProgress?: CountView;
    readonly openTickets?: CountView;
  };
  readonly kpis: {
    readonly totalUsers?: CountView & { readonly newLast30Days: number };
    readonly activeUsers?: CountView & { readonly percentOfUsers: number };
    readonly newRegistrations?: CountView & { readonly previous30Days: number };
    /** Paid subscriptions active, trialing or past due now. */
    readonly activeSubscriptions?: CountView;
    /** Monthly recurring revenue in US cents (yearly prices count a twelfth). */
    readonly monthlyRecurringRevenue?: {
      readonly tracked: true;
      readonly valueCents: number;
      readonly currency: 'usd';
    };
    /** Sessions held in the last 30 days. */
    readonly studySessions?: CountView;
    readonly videoMinutes?: UntrackedView;
    readonly openTickets?: CountView & { readonly overdue: number };
    /** Study groups that exist now (active or suspended). */
    readonly studyGroups?: CountView & { readonly suspended: number };
  };
  readonly pendingTickets?: {
    readonly tracked: true;
    readonly total: number;
    readonly items: PendingTicketView[];
  };
  readonly recentPayments?: { readonly tracked: true; readonly items: TransactionRowView[] };
  readonly failedVideoSessions?: UntrackedView;
  readonly activity?: { readonly tracked: true; readonly items: ActivityView[] };
}

const startOfMonthUtc = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Admin dashboard › Overview: real counts and short lists, by permission. */
@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly billingFigures: AdminBillingService,
  ) {}

  async overview(admin: AuthenticatedAdministrator, now = new Date()): Promise<DashboardView> {
    const can = (permission: string) => admin.permissions.includes(permission);
    const [users, tickets, activity, bookings, groups, recurring, payments] = await Promise.all([
      can('users.view') ? this.users(now) : null,
      can('tickets.view') ? this.tickets(now) : null,
      can('audit.view') ? this.activity() : null,
      can('bookings.view') ? this.sessions(now) : null,
      can('groups.view') ? this.groups() : null,
      can('billing.view') ? this.billingFigures.recurring() : null,
      can('billing.view') ? this.billingFigures.recentPayments() : null,
    ]);
    const video = can('video.view');

    return {
      generatedAt: now.toISOString(),
      now: {
        ...(users ? { activeNow: { tracked: true, value: users.activeNow } } : {}),
        ...(bookings ? { sessionsInProgress: { tracked: true, value: bookings.inProgress } } : {}),
        ...(tickets ? { openTickets: { tracked: true, value: tickets.open } } : {}),
      },
      kpis: {
        ...(users
          ? {
              totalUsers: { tracked: true, value: users.total, newLast30Days: users.newLast30 },
              activeUsers: {
                tracked: true,
                value: users.activeThisMonth,
                percentOfUsers:
                  users.total === 0 ? 0 : Math.round((users.activeThisMonth / users.total) * 100),
              },
              newRegistrations: {
                tracked: true,
                value: users.newLast30,
                previous30Days: users.newPrevious30,
              },
            }
          : {}),
        ...(recurring
          ? {
              activeSubscriptions: { tracked: true, value: recurring.active },
              monthlyRecurringRevenue: {
                tracked: true,
                valueCents: recurring.mrrCents,
                currency: 'usd',
              },
            }
          : {}),
        ...(bookings ? { studySessions: { tracked: true, value: bookings.heldLast30 } } : {}),
        ...(video ? { videoMinutes: UNTRACKED } : {}),
        ...(tickets
          ? { openTickets: { tracked: true, value: tickets.open, overdue: tickets.overdue } }
          : {}),
        ...(groups
          ? {
              studyGroups: {
                tracked: true,
                value: groups.active + groups.suspended,
                suspended: groups.suspended,
              },
            }
          : {}),
      },
      ...(tickets
        ? { pendingTickets: { tracked: true, total: tickets.pending, items: tickets.items } }
        : {}),
      ...(payments ? { recentPayments: { tracked: true, items: payments } } : {}),
      ...(video ? { failedVideoSessions: UNTRACKED } : {}),
      ...(activity ? { activity: { tracked: true, items: activity } } : {}),
    };
  }

  /** Study groups that exist now, and how many of them are suspended. */
  private async groups() {
    const [active, suspended] = await Promise.all([
      this.prisma.studyGroup.count({ where: { status: 'ACTIVE' } }),
      this.prisma.studyGroup.count({ where: { status: 'SUSPENDED' } }),
    ]);
    return { active, suspended };
  }

  /** Study sessions under way now, and held (completed) in the last 30 days. */
  private async sessions(now: Date) {
    const since = new Date(now.getTime() - DASHBOARD_RULES.registrationWindowMs);
    const [inProgress, heldLast30] = await Promise.all([
      this.prisma.studySession.count({
        where: { status: 'CONFIRMED', startsAt: { lte: now }, endsAt: { gt: now } },
      }),
      this.prisma.studySession.count({
        where: {
          OR: [
            { status: 'COMPLETED', endsAt: { gte: since, lte: now } },
            { status: 'CONFIRMED', endsAt: { gte: since, lte: now } },
          ],
        },
      }),
    ]);
    return { inProgress, heldLast30 };
  }

  private async users(now: Date) {
    const windowStart = new Date(now.getTime() - DASHBOARD_RULES.registrationWindowMs);
    const previousStart = new Date(now.getTime() - 2 * DASHBOARD_RULES.registrationWindowMs);
    const recently = new Date(now.getTime() - DASHBOARD_RULES.activeNowWindowMs);
    const [total, newLast30, newPrevious30, activeThisMonth, activeNow] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: windowStart } } }),
      this.prisma.user.count({ where: { createdAt: { gte: previousStart, lt: windowStart } } }),
      // A session is used when the candidate logs in and each time the app refreshes it.
      this.prisma.user.count({
        where: { sessions: { some: { lastUsedAt: { gte: startOfMonthUtc(now) } } } },
      }),
      this.prisma.user.count({
        where: { sessions: { some: { lastUsedAt: { gte: recently }, revokedAt: null } } },
      }),
    ]);
    return { total, newLast30, newPrevious30, activeThisMonth, activeNow };
  }

  private async tickets(now: Date) {
    const awaitingReply = { status: SupportTicketStatus.OPEN, firstRespondedAt: null };
    const priorities = Object.values(SupportTicketPriority);
    const [open, pending, overdueByPriority, rows] = await Promise.all([
      this.prisma.supportTicket.count({ where: { status: { in: [...UNRESOLVED_STATUSES] } } }),
      this.prisma.supportTicket.count({ where: { ...awaitingReply, assignedToId: null } }),
      Promise.all(
        priorities.map((priority) =>
          this.prisma.supportTicket.count({
            where: {
              ...awaitingReply,
              priority,
              createdAt: { lt: new Date(now.getTime() - REPLY_TARGET_MS[priority]) },
            },
          }),
        ),
      ),
      // Postgres sorts enums in declaration order: Urgent first. Then the longest waiting.
      this.prisma.supportTicket.findMany({
        where: { ...awaitingReply, assignedToId: null },
        orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
        take: DASHBOARD_RULES.pendingListSize,
        include: { user: { select: { firstName: true, lastName: true } } },
      }),
    ]);
    const items: PendingTicketView[] = rows.map((ticket) => ({
      id: ticket.id,
      reference: ticketReference(ticket.number),
      subject: ticket.subject,
      candidateName: `${ticket.user.firstName} ${ticket.user.lastName}`.trim(),
      topic: TOPIC_FROM_DB[ticket.topic],
      priority: PRIORITY_FROM_DB[ticket.priority],
      overdue: isOverdue(ticket, now),
      createdAt: ticket.createdAt.toISOString(),
    }));
    return { open, pending, overdue: overdueByPriority.reduce((a, b) => a + b, 0), items };
  }

  private async activity(): Promise<ActivityView[]> {
    const events = await this.prisma.auditLog.findMany({
      where: {
        outcome: AuditOutcome.SUCCESS,
        administratorId: { not: null },
        OR: [
          { action: { in: [...ACTIVITY_ACTIONS] } },
          ...ACTIVITY_ACTION_PREFIXES.map((prefix) => ({ action: { startsWith: prefix } })),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: DASHBOARD_RULES.activityScan,
      include: {
        administrator: { select: { id: true, firstName: true, lastName: true, photoKey: true } },
      },
    });
    const items: ActivityView[] = [];
    for (const event of events) {
      const metadata =
        event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
          ? (event.metadata as Record<string, unknown>)
          : null;
      const description = describeActivity(event.action, metadata, event.location);
      if (!description) continue;
      items.push({
        id: event.id,
        administrator: {
          id: event.administrator?.id ?? null,
          name: event.administrator
            ? `${event.administrator.firstName} ${event.administrator.lastName}`.trim()
            : 'A removed administrator',
          photoUrl: this.storage.publicUrlOrNull(event.administrator?.photoKey ?? null),
        },
        description,
        createdAt: event.createdAt.toISOString(),
      });
      if (items.length === DASHBOARD_RULES.listSize) break;
    }
    return items;
  }
}
