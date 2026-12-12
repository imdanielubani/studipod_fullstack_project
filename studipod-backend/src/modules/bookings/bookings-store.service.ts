import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { countStrikes, reliabilitySince, type StrikeCount } from './session-rules';
import type { BookingSettings } from './bookings.constants';

const PERSON = {
  select: { id: true, firstName: true, lastName: true, email: true, photoKey: true },
} as const;

/** Everything a session view needs. */
export const SESSION_INCLUDE = {
  organiser: PERSON,
  pendingProposedBy: PERSON,
  cancelledBy: PERSON,
  cancelledByAdmin: { select: { id: true, firstName: true, lastName: true } },
  participants: {
    include: { user: PERSON, noShowMarker: PERSON },
    orderBy: [{ role: 'asc' }, { userId: 'asc' }],
  },
  events: {
    include: {
      actorUser: PERSON,
      actorAdmin: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  disputes: {
    include: { resolvedBy: { select: { id: true, firstName: true, lastName: true } } },
  },
} as const satisfies Prisma.StudySessionInclude;

export type SessionRecord = Prisma.StudySessionGetPayload<{ include: typeof SESSION_INCLUDE }>;
export type SeatRecord = SessionRecord['participants'][number];
export type PersonRecord = SeatRecord['user'];

type Db = Prisma.TransactionClient | PrismaService;

/** Reads and housekeeping shared by the webapp Sessions endpoints and admin Bookings. */
@Injectable()
export class BookingsStoreService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lapses proposals past their expiry and completes confirmed sessions past their end. */
  async sweep(now = new Date()): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.studySession.updateMany({
        where: { status: 'PROPOSED', expiresAt: { lte: now } },
        data: { status: 'EXPIRED' },
      }),
      this.prisma.studySession.updateMany({
        where: { status: 'CONFIRMED', endsAt: { lte: now } },
        data: { status: 'COMPLETED' },
      }),
    ]);
  }

  find(id: string, db: Db = this.prisma): Promise<SessionRecord | null> {
    return db.studySession.findUnique({ where: { id }, include: SESSION_INCLUDE });
  }

  findMany(args: Omit<Prisma.StudySessionFindManyArgs, 'include' | 'select'>) {
    return this.prisma.studySession.findMany({ ...args, include: SESSION_INCLUDE });
  }

  /** Strikes in the reliability window for each candidate. */
  async strikesFor(
    userIds: readonly string[],
    settings: BookingSettings,
    now: Date,
  ): Promise<Map<string, StrikeCount>> {
    const since = reliabilitySince(settings, now);
    const seats = await this.prisma.studySessionParticipant.findMany({
      where: {
        userId: { in: [...userIds] },
        OR: [{ lateCancellationAt: { gte: since } }, { noShowAt: { gte: since } }],
      },
      select: {
        userId: true,
        lateCancellationAt: true,
        lateClearedAt: true,
        noShowAt: true,
        noShowReversedAt: true,
      },
    });
    const byUser = new Map<string, typeof seats>();
    for (const seat of seats) byUser.set(seat.userId, [...(byUser.get(seat.userId) ?? []), seat]);
    return new Map(userIds.map((id) => [id, countStrikes(byUser.get(id) ?? [], since)]));
  }

  /** The candidate's restriction if it is still in force. */
  async activeRestriction(userId: string, now: Date) {
    const restriction = await this.prisma.bookingRestriction.findUnique({
      where: { userId },
      include: { createdBy: { select: { id: true, firstName: true, lastName: true } } },
    });
    return restriction && restriction.until > now ? restriction : null;
  }
}
