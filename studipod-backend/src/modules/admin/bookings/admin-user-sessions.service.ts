import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { BookingSettingsService } from '../../bookings/booking-settings.service';
import { BookingsStoreService } from '../../bookings/bookings-store.service';
import { countStrikes, reliabilitySince } from '../../bookings/session-rules';
import { userNotFound } from '../users/admin-users.errors';
import { ADMIN_BOOKINGS_RULES as RULES } from './admin-bookings.constants';
import { AdminBookingSessionsService } from './admin-booking-sessions.service';
import { restrictionView, type RestrictionView } from './admin-bookings-problems.service';
import { adminSession, type AdminSession } from './admin-booking-views';
import { feedbackTotalsOf, type FeedbackTotals } from './admin-session-feedback';

export interface UserSessionsView {
  readonly totals: {
    readonly completed: number;
    readonly cancelled: number;
    readonly noShows: number;
    readonly lateCancellations: number;
    /** In the reliability window. */
    readonly strikes: number;
    readonly minutesPractised: number;
  } & FeedbackTotals;
  readonly restriction: RestrictionView | null;
  readonly recent: readonly AdminSession[];
}

/** Users › profile › Sessions: a candidate's sessions and reliability. Read only. */
@Injectable()
export class AdminUserSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
    private readonly settings: BookingSettingsService,
    private readonly sessions: AdminBookingSessionsService,
  ) {}

  async sessionsOf(userId: string, now = new Date()): Promise<UserSessionsView> {
    if (!isUuid(userId)) throw userNotFound();
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw userNotFound();
    await this.store.sweep(now);
    const held = {
      participants: { some: { userId, response: 'ACCEPTED' as const, leftAt: null } },
    };
    const [completed, cancelled, practised, seats, settings, restriction, recent, ctx, feedback] =
      await Promise.all([
        this.prisma.studySession.count({ where: { ...held, status: 'COMPLETED' } }),
        this.prisma.studySession.count({
          where: { participants: { some: { userId } }, status: 'CANCELLED' },
        }),
        this.prisma.studySession.aggregate({
          where: { ...held, status: 'COMPLETED' },
          _sum: { minutes: true },
        }),
        this.prisma.studySessionParticipant.findMany({
          where: {
            userId,
            OR: [{ lateCancellationAt: { not: null } }, { noShowAt: { not: null } }],
          },
          select: {
            lateCancellationAt: true,
            lateClearedAt: true,
            noShowAt: true,
            noShowReversedAt: true,
          },
        }),
        this.settings.current(),
        this.store.activeRestriction(userId, now),
        this.store.findMany({
          where: { participants: { some: { userId } }, status: { not: 'WITHDRAWN' } },
          orderBy: { startsAt: 'desc' },
          take: RULES.userRecent,
        }),
        this.sessions.context(now),
        feedbackTotalsOf(this.prisma, userId),
      ]);
    const allTime = countStrikes(seats, null);
    const recentStrikes = countStrikes(seats, reliabilitySince(settings, now));
    return {
      totals: {
        completed,
        cancelled,
        noShows: allTime.noShows,
        lateCancellations: allTime.lateCancellations,
        strikes: recentStrikes.strikes,
        minutesPractised: practised._sum.minutes ?? 0,
        ...feedback,
      },
      restriction: restriction ? restrictionView(restriction) : null,
      recent: recent.map((session) => adminSession(session, ctx)),
    };
  }
}
