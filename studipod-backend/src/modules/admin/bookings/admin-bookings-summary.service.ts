import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { BookingsStoreService } from '../../bookings/bookings-store.service';
import type { ActivityPeriod } from '../matching/admin-matching.constants';
import {
  resolveActivityRange,
  type ActivityBucket,
  type ActivityRange,
} from '../matching/activity-range';

export interface BookingsSummaryView {
  readonly range: { readonly from: string; readonly to: string; readonly bucket: ActivityBucket };
  readonly totals: {
    readonly scheduledToday: number;
    readonly inProgress: number;
    readonly completed: number;
    readonly cancelled: number;
    readonly noShows: number;
    readonly lateCancellations: number;
    readonly cancelRate: number;
    readonly noShowRate: number;
  };
  readonly series: readonly {
    readonly at: string;
    readonly completed: number;
    readonly cancelled: number;
    readonly noShows: number;
  }[];
}

const DAY_MS = 86_400_000;
type Row = { bucket: Date; count: bigint };

const ratio = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 1000;

/** Bookings › Sessions summary: what happened to sessions in the period. */
@Injectable()
export class AdminBookingsSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
  ) {}

  async summary(
    period: ActivityPeriod,
    custom: { from?: string; to?: string } = {},
    now = new Date(),
  ): Promise<BookingsSummaryView> {
    const range = resolveActivityRange(period, custom, now);
    await this.store.sweep(now);
    const [totals, series] = await Promise.all([this.totals(range, now), this.series(range)]);
    return {
      range: { from: range.from.toISOString(), to: range.to.toISOString(), bucket: range.bucket },
      totals,
      series,
    };
  }

  /** Sessions confirmed and under way right now (for the dashboard too). */
  inProgress(now: Date): Promise<number> {
    return this.prisma.studySession.count({
      where: { status: 'CONFIRMED', startsAt: { lte: now }, endsAt: { gt: now } },
    });
  }

  private async totals(range: ActivityRange, now: Date): Promise<BookingsSummaryView['totals']> {
    const within = { gte: range.from, lt: range.to };
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [scheduledToday, inProgress, completed, cancelled, noShowSessions, noShows, late] =
      await Promise.all([
        this.prisma.studySession.count({
          where: {
            status: { in: ['CONFIRMED', 'COMPLETED', 'NO_SHOW'] },
            startsAt: { gte: today, lt: new Date(today.getTime() + DAY_MS) },
          },
        }),
        this.inProgress(now),
        this.prisma.studySession.count({ where: { status: 'COMPLETED', endsAt: within } }),
        this.prisma.studySession.count({ where: { status: 'CANCELLED', cancelledAt: within } }),
        this.prisma.studySession.count({ where: { status: 'NO_SHOW', startsAt: within } }),
        this.prisma.studySessionParticipant.count({
          where: { noShowAt: within, noShowReversedAt: null },
        }),
        this.prisma.studySessionParticipant.count({
          where: { lateCancellationAt: within, lateClearedAt: null },
        }),
      ]);
    const settled = completed + cancelled + noShowSessions;
    return {
      scheduledToday,
      inProgress,
      completed,
      cancelled,
      noShows,
      lateCancellations: late,
      cancelRate: ratio(cancelled, settled),
      noShowRate: ratio(noShowSessions, settled),
    };
  }

  private async series(range: ActivityRange): Promise<BookingsSummaryView['series']> {
    const unit: ActivityBucket = range.bucket;
    const [completed, cancelled, noShows] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        SELECT date_trunc(${unit}::text, ends_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket, COUNT(*) AS count
        FROM study_sessions
        WHERE status = 'COMPLETED' AND ends_at >= ${range.from} AND ends_at < ${range.to}
        GROUP BY 1`,
      this.prisma.$queryRaw<Row[]>`
        SELECT date_trunc(${unit}::text, cancelled_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket, COUNT(*) AS count
        FROM study_sessions
        WHERE status = 'CANCELLED' AND cancelled_at >= ${range.from} AND cancelled_at < ${range.to}
        GROUP BY 1`,
      this.prisma.$queryRaw<Row[]>`
        SELECT date_trunc(${unit}::text, no_show_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket, COUNT(*) AS count
        FROM study_session_participants
        WHERE no_show_reversed_at IS NULL AND no_show_at >= ${range.from} AND no_show_at < ${range.to}
        GROUP BY 1`,
    ]);
    const byTime = (rows: Row[]) =>
      new Map(rows.map((row) => [new Date(row.bucket).getTime(), Number(row.count)]));
    const completedAt = byTime(completed);
    const cancelledAt = byTime(cancelled);
    const noShowAt = byTime(noShows);
    return range.starts.map((start) => ({
      at: start.toISOString(),
      completed: completedAt.get(start.getTime()) ?? 0,
      cancelled: cancelledAt.get(start.getTime()) ?? 0,
      noShows: noShowAt.get(start.getTime()) ?? 0,
    }));
  }
}
