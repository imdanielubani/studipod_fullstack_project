import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { timeZoneOf } from '../../modules/notifications/notification-content.service';
import { profileOf, weekTotals, type HomeView } from './home-summary';
import { weekOf } from './home-week';

const DAY_MS = 86_400_000;
/** Seats are read from this far either side of now: any week, in any time zone. */
const WINDOW_DAYS = 8;

/**
 * Webapp Home: the figures no other route gives (this week's sessions and practice time,
 * what is missing from the profile). Three reads in parallel, nothing written.
 */
@Injectable()
export class HomeService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, now = new Date()): Promise<HomeView> {
    const [user, onboarding, seats] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { photoKey: true } }),
      this.prisma.candidateOnboarding.findUnique({
        where: { userId },
        select: { answers: true, answeredSteps: true },
      }),
      this.prisma.studySessionParticipant.findMany({
        where: {
          userId,
          response: 'ACCEPTED',
          leftAt: null,
          session: {
            status: { in: ['CONFIRMED', 'COMPLETED'] },
            startsAt: {
              gte: new Date(now.getTime() - WINDOW_DAYS * DAY_MS),
              lt: new Date(now.getTime() + WINDOW_DAYS * DAY_MS),
            },
          },
        },
        select: {
          noShowAt: true,
          noShowReversedAt: true,
          session: { select: { status: true, startsAt: true, endsAt: true, minutes: true } },
        },
      }),
    ]);
    const week = weekOf(now, timeZoneOf(onboarding?.answers));
    const totals = weekTotals(seats, week, now);
    return {
      week: {
        startsAt: week.startsAt.toISOString(),
        endsAt: week.endsAt.toISOString(),
        timeZone: week.timeZone,
      },
      sessionsThisWeek: totals.sessions,
      practiceMinutesThisWeek: totals.practiceMinutes,
      profile: profileOf(onboarding?.answeredSteps ?? [], Boolean(user?.photoKey)),
    };
  }
}
