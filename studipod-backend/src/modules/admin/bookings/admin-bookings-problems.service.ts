import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { BookingSettingsService } from '../../bookings/booking-settings.service';
import { BookingsStoreService } from '../../bookings/bookings-store.service';
import { reliabilitySince } from '../../bookings/session-rules';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  ADMIN_BOOKINGS_AUDIT as AUDIT,
  ADMIN_BOOKINGS_RULES as RULES,
  type DisputeFilter,
  type DisputeOutcome,
} from './admin-bookings.constants';
import {
  AdminBookingSessionsService,
  bookingInvalidState,
  bookingNotFound,
  reverseNoShowIn,
} from './admin-booking-sessions.service';
import {
  adminDispute,
  adminPerson,
  adminRef,
  type AdminDispute,
  type AdminPerson,
  type AdminRef,
} from './admin-booking-views';

export interface DisputePage {
  readonly items: readonly AdminDispute[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly openCount: number;
}

export interface RestrictionView {
  readonly until: string;
  readonly note: string;
  readonly by: AdminRef | null;
}

export interface ReliabilityRow {
  readonly candidate: AdminPerson;
  readonly strikes: number;
  readonly lateCancellations: number;
  readonly noShows: number;
  readonly lastStrikeAt: string | null;
  readonly restriction: RestrictionView | null;
}

export interface ReliabilityPage {
  readonly items: readonly ReliabilityRow[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

const PERSON = {
  select: { id: true, firstName: true, lastName: true, email: true, photoKey: true },
} as const;
const NAMED_ADMIN = { select: { id: true, firstName: true, lastName: true } } as const;
const DISPUTE_INCLUDE = {
  resolvedBy: NAMED_ADMIN,
  session: {
    select: {
      id: true,
      title: true,
      startsAt: true,
      participants: { include: { user: PERSON, noShowMarker: PERSON } },
    },
  },
} as const;
const DAY_MS = 86_400_000;

type Tally = { late: number; noShows: number; last: number };

/** Bookings › Problems: no-show disputes, reliability and booking restrictions. */
@Injectable()
export class AdminBookingsProblemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: BookingSettingsService,
    private readonly store: BookingsStoreService,
    private readonly sessions: AdminBookingSessionsService,
    private readonly audit: AuditLogService,
  ) {}

  async disputes(
    filter: DisputeFilter,
    page: number,
    pageSize: number,
    now = new Date(),
  ): Promise<DisputePage> {
    const where =
      filter === 'open'
        ? { status: 'OPEN' as const }
        : { status: { in: ['UPHELD' as const, 'REVERSED' as const] } };
    const [rows, total, openCount, ctx] = await Promise.all([
      this.prisma.bookingDispute.findMany({
        where,
        include: DISPUTE_INCLUDE,
        orderBy: filter === 'open' ? { createdAt: 'asc' } : { resolvedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.bookingDispute.count({ where }),
      this.prisma.bookingDispute.count({ where: { status: 'OPEN' } }),
      this.sessions.context(now),
    ]);
    return {
      items: rows.map((row) => adminDispute(row, row.session, ctx)),
      page,
      pageSize,
      total,
      openCount,
    };
  }

  /** Upheld keeps the no-show; reversed removes it (and its strike). */
  async resolve(
    disputeId: string,
    outcome: DisputeOutcome,
    note: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    now = new Date(),
  ): Promise<AdminDispute> {
    if (!isUuid(disputeId)) throw bookingNotFound('dispute');
    const dispute = await this.prisma.bookingDispute.findUnique({ where: { id: disputeId } });
    if (!dispute) throw bookingNotFound('dispute');
    if (dispute.status !== 'OPEN') throw bookingInvalidState('This dispute is already resolved.');
    const session = await this.store.find(dispute.sessionId);
    if (!session) throw bookingNotFound('dispute');
    await this.prisma.$transaction(async (tx) => {
      if (outcome === 'reversed') {
        await reverseNoShowIn(tx, session, dispute.userId, admin.id, note, now);
      } else {
        const changed = await tx.bookingDispute.updateMany({
          where: { id: dispute.id, status: 'OPEN' },
          data: { status: 'UPHELD', resolvedAt: now, resolvedById: admin.id, resolutionNote: note },
        });
        if (changed.count === 0) throw bookingInvalidState('This dispute is already resolved.');
      }
      await tx.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'DISPUTE_RESOLVED',
          actorAdminId: admin.id,
          note,
          data: { userId: dispute.userId, outcome },
        },
      });
    });
    await this.audit.record({
      action: AUDIT.disputeResolved,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { disputeId: dispute.id, sessionId: session.id, outcome, note },
    });
    const row = await this.prisma.bookingDispute.findUniqueOrThrow({
      where: { id: dispute.id },
      include: DISPUTE_INCLUDE,
    });
    return adminDispute(row, row.session, await this.sessions.context(now));
  }

  /** Candidates at or over the strike limit in the window, and everyone restricted now. */
  async reliability(page: number, pageSize: number, now = new Date()): Promise<ReliabilityPage> {
    const settings = await this.settings.current();
    const since = reliabilitySince(settings, now);
    const [late, noShows, restrictions] = await Promise.all([
      this.prisma.studySessionParticipant.groupBy({
        by: ['userId'],
        where: { lateCancellationAt: { gte: since }, lateClearedAt: null },
        _count: { _all: true },
        _max: { lateCancellationAt: true },
      }),
      this.prisma.studySessionParticipant.groupBy({
        by: ['userId'],
        where: { noShowAt: { gte: since }, noShowReversedAt: null },
        _count: { _all: true },
        _max: { noShowAt: true },
      }),
      this.prisma.bookingRestriction.findMany({
        where: { until: { gt: now } },
        include: { createdBy: NAMED_ADMIN },
      }),
    ]);
    const tallies = new Map<string, Tally>();
    const tally = (id: string) => tallies.get(id) ?? { late: 0, noShows: 0, last: 0 };
    for (const row of late) {
      const current = tally(row.userId);
      tallies.set(row.userId, {
        ...current,
        late: row._count._all,
        last: Math.max(current.last, row._max.lateCancellationAt?.getTime() ?? 0),
      });
    }
    for (const row of noShows) {
      const current = tally(row.userId);
      tallies.set(row.userId, {
        ...current,
        noShows: row._count._all,
        last: Math.max(current.last, row._max.noShowAt?.getTime() ?? 0),
      });
    }
    const restrictedBy = new Map(restrictions.map((item) => [item.userId, item]));
    const flagged = [...new Set([...tallies.keys(), ...restrictedBy.keys()])]
      .map((id) => ({ id, ...tally(id) }))
      .filter(
        (row) =>
          row.late + row.noShows >= settings.reliability.flagAfterStrikes ||
          restrictedBy.has(row.id),
      )
      .sort((a, b) => b.late + b.noShows - (a.late + a.noShows) || b.last - a.last);
    const slice = flagged.slice((page - 1) * pageSize, page * pageSize);
    const [users, ctx] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: slice.map((row) => row.id) } }, ...PERSON }),
      this.sessions.context(now),
    ]);
    const byId = new Map(users.map((user) => [user.id, user]));
    const items = slice.flatMap((row) => {
      const user = byId.get(row.id);
      if (!user) return [];
      const restriction = restrictedBy.get(row.id);
      return [
        {
          candidate: adminPerson(user, ctx),
          strikes: row.late + row.noShows,
          lateCancellations: row.late,
          noShows: row.noShows,
          lastStrikeAt: row.last > 0 ? new Date(row.last).toISOString() : null,
          restriction: restriction ? restrictionView(restriction) : null,
        },
      ];
    });
    return { items, page, pageSize, total: flagged.length };
  }

  async restrict(
    userId: string,
    days: number,
    note: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    now = new Date(),
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw bookingNotFound('user');
    const until = new Date(now.getTime() + Math.min(days, RULES.maxRestrictionDays) * DAY_MS);
    await this.prisma.bookingRestriction.upsert({
      where: { userId },
      create: { userId, until, note, createdById: admin.id },
      update: { until, note, createdById: admin.id, createdAt: now },
    });
    await this.audit.record({
      action: AUDIT.restrictionAdded,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { userId, days, until: until.toISOString(), note },
    });
  }

  async lift(
    userId: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<void> {
    if (!isUuid(userId)) throw bookingNotFound('user');
    const removed = await this.prisma.bookingRestriction.deleteMany({ where: { userId } });
    if (removed.count === 0) return;
    await this.audit.record({
      action: AUDIT.restrictionLifted,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { userId },
    });
  }
}

export function restrictionView(restriction: {
  until: Date;
  note: string;
  createdBy: { id: string; firstName: string; lastName: string } | null;
}): RestrictionView {
  return {
    until: restriction.until.toISOString(),
    note: restriction.note,
    by: restriction.createdBy ? adminRef(restriction.createdBy) : null,
  };
}
