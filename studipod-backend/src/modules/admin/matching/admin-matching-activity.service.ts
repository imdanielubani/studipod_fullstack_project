import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import type { MatchingSettings, Rating } from '../../matching/matching.constants';
import { RATINGS } from '../../matching/matching.constants';
import { scoreContext } from '../../matching/match-reasons';
import { ratingFor, scoreMatch } from '../../matching/match-score';
import { MatchingPoolService } from '../../matching/matching-pool.service';
import { MatchingSettingsService } from '../../matching/matching-settings.service';
import { ADMIN_MATCHING_RULES as RULES, type ActivityPeriod } from './admin-matching.constants';
import { resolveActivityRange, type ActivityBucket, type ActivityRange } from './activity-range';

export interface MatchingActivityView {
  readonly period: ActivityPeriod;
  readonly from: string;
  readonly to: string;
  /** What each `daily` entry covers: an hour (dates are ISO times) or a day (YYYY-MM-DD). */
  readonly bucket: ActivityBucket;
  readonly totals: {
    readonly sent: number;
    readonly accepted: number;
    readonly declined: number;
    readonly expired: number;
    readonly withdrawn: number;
    readonly pending: number;
    readonly acceptanceRate: number;
    readonly medianReplyHours: number | null;
    readonly newConnections: number;
    readonly removedConnections: number;
    readonly limitReached: number;
    readonly blocks: number;
    readonly reports: number;
  };
  readonly funnel: readonly { key: string; label: string; users: number }[];
  readonly daily: readonly { date: string; sent: number; accepted: number }[];
  readonly scoreBands: readonly { band: Rating; sent: number; accepted: number; rate: number }[];
  readonly exams: readonly {
    examId: string;
    name: string;
    candidates: number;
    withoutMatches: number;
  }[];
}

type Range = Pick<ActivityRange, 'from' | 'to'>;

const ratio = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 1000;

/** Matching › Activity: requests sent in the period and what became of them. */
@Injectable()
export class AdminMatchingActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: MatchingSettingsService,
    private readonly pool: MatchingPoolService,
    private readonly store: CatalogueStore,
  ) {}

  async activity(
    period: ActivityPeriod,
    custom: { from?: string; to?: string } = {},
    now = new Date(),
  ): Promise<MatchingActivityView> {
    const range = resolveActivityRange(period, custom, now);
    await this.expireStale(now);
    const settings = await this.settings.current();
    const [totals, funnel, daily, scoreBands, exams] = await Promise.all([
      this.totals(range),
      this.funnel(range),
      this.series(range),
      this.scoreBands(range, settings),
      this.supply(settings, now),
    ]);
    return {
      period,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      bucket: range.bucket,
      totals,
      funnel,
      daily,
      scoreBands,
      exams,
    };
  }

  /** Every pending request past its expiry, so counts are current. */
  private async expireStale(now: Date): Promise<void> {
    await this.prisma.connectionRequest.updateMany({
      where: { status: 'PENDING', expiresAt: { lte: now } },
      data: { status: 'EXPIRED' },
    });
  }

  private async totals(range: Range): Promise<MatchingActivityView['totals']> {
    const created = { createdAt: { gte: range.from, lt: range.to } };
    const [byStatus, median, newConnections, removedConnections, limitReached, blocks, reports] =
      await Promise.all([
        this.prisma.connectionRequest.groupBy({
          by: ['status'],
          where: created,
          _count: { _all: true },
        }),
        this.prisma.$queryRaw<{ hours: number | null }[]>`
          SELECT percentile_cont(0.5) WITHIN GROUP (
            ORDER BY EXTRACT(EPOCH FROM (responded_at - created_at)) / 3600
          ) AS hours
          FROM connection_requests
          WHERE created_at >= ${range.from} AND created_at < ${range.to}
            AND status IN ('ACCEPTED', 'DECLINED') AND responded_at IS NOT NULL`,
        this.prisma.partnership.count({ where: created }),
        this.prisma.partnership.count({ where: { endedAt: { gte: range.from, lt: range.to } } }),
        this.prisma.matchingEvent.count({ where: { ...created, kind: 'LIMIT_REACHED' } }),
        this.prisma.userBlock.count({ where: created }),
        this.prisma.userReport.count({ where: created }),
      ]);
    const count = (status: string) =>
      byStatus.find((row) => row.status === status)?._count._all ?? 0;
    const accepted = count('ACCEPTED');
    const declined = count('DECLINED');
    const expired = count('EXPIRED');
    const hours = median[0]?.hours;
    return {
      sent: byStatus.reduce((sum, row) => sum + row._count._all, 0),
      accepted,
      declined,
      expired,
      withdrawn: count('WITHDRAWN'),
      pending: count('PENDING'),
      acceptanceRate: ratio(accepted, accepted + declined + expired),
      medianReplyHours: hours == null ? null : Math.round(Number(hours) * 10) / 10,
      newConnections,
      removedConnections,
      limitReached,
      blocks,
      reports,
    };
  }

  private async funnel(range: Range): Promise<MatchingActivityView['funnel']> {
    const [row] = await this.prisma.$queryRaw<
      { discover: bigint; profile: bigint; request: bigint; accepted: bigint }[]
    >`
      SELECT
        (SELECT COUNT(DISTINCT user_id) FROM matching_events
          WHERE kind = 'DISCOVER_VIEWED' AND created_at >= ${range.from} AND created_at < ${range.to}) AS discover,
        (SELECT COUNT(DISTINCT user_id) FROM matching_events
          WHERE kind = 'PROFILE_VIEWED' AND created_at >= ${range.from} AND created_at < ${range.to}) AS profile,
        (SELECT COUNT(DISTINCT sender_id) FROM connection_requests
          WHERE created_at >= ${range.from} AND created_at < ${range.to}) AS request,
        (SELECT COUNT(DISTINCT sender_id) FROM connection_requests
          WHERE status = 'ACCEPTED' AND created_at >= ${range.from} AND created_at < ${range.to}) AS accepted`;
    return [
      { key: 'discover', label: 'Opened Discover', users: Number(row?.discover ?? 0) },
      { key: 'profile', label: 'Viewed a profile', users: Number(row?.profile ?? 0) },
      { key: 'request', label: 'Sent a request', users: Number(row?.request ?? 0) },
      { key: 'accepted', label: 'Had a request accepted', users: Number(row?.accepted ?? 0) },
    ];
  }

  /** Requests sent and accepted in each hour or day of the range, empty buckets included. */
  private async series(range: ActivityRange): Promise<MatchingActivityView['daily']> {
    const unit: ActivityBucket = range.bucket;
    const [sent, accepted] = await Promise.all([
      this.prisma.$queryRaw<{ bucket: Date; count: bigint }[]>`
        SELECT date_trunc(${unit}::text, created_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket, COUNT(*) AS count
        FROM connection_requests
        WHERE created_at >= ${range.from} AND created_at < ${range.to}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ bucket: Date; count: bigint }[]>`
        SELECT date_trunc(${unit}::text, responded_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket, COUNT(*) AS count
        FROM connection_requests
        WHERE status = 'ACCEPTED' AND responded_at >= ${range.from} AND responded_at < ${range.to}
        GROUP BY 1`,
    ]);
    const byTime = (rows: { bucket: Date; count: bigint }[]) =>
      new Map(rows.map((row) => [new Date(row.bucket).getTime(), Number(row.count)]));
    const sentAt = byTime(sent);
    const acceptedAt = byTime(accepted);
    return range.starts.map((start) => ({
      date: range.bucket === 'hour' ? start.toISOString() : start.toISOString().slice(0, 10),
      sent: sentAt.get(start.getTime()) ?? 0,
      accepted: acceptedAt.get(start.getTime()) ?? 0,
    }));
  }

  private async scoreBands(
    range: Range,
    settings: MatchingSettings,
  ): Promise<MatchingActivityView['scoreBands']> {
    const rows = await this.prisma.connectionRequest.groupBy({
      by: ['matchPercent', 'status'],
      where: { createdAt: { gte: range.from, lt: range.to } },
      _count: { _all: true },
    });
    return RATINGS.map((band) => {
      const inBand = rows.filter((row) => ratingFor(row.matchPercent, settings.ratings) === band);
      const sent = inBand.reduce((sum, row) => sum + row._count._all, 0);
      const accepted = inBand
        .filter((row) => row.status === 'ACCEPTED')
        .reduce((sum, row) => sum + row._count._all, 0);
      return { band, sent, accepted, rate: ratio(accepted, sent) };
    });
  }

  /**
   * Candidates per exam, and how many of them get no recommendations (nobody on the exam or
   * a related one at the minimum score).
   */
  private async supply(
    settings: MatchingSettings,
    now: Date,
  ): Promise<MatchingActivityView['exams']> {
    const rows = await this.prisma.$queryRaw<{ exam_id: string; candidates: bigint }[]>`
      SELECT e ->> 'examId' AS exam_id, COUNT(DISTINCT o.user_id) AS candidates
      FROM candidate_onboarding o
      JOIN users u ON u.id = o.user_id
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
      WHERE o.finished_at IS NOT NULL AND u.status = 'ACTIVE' AND u.email_verified_at IS NOT NULL
      GROUP BY 1
      ORDER BY 2 DESC, 1
      LIMIT ${RULES.supplyExams}`;
    const catalogue = await this.store.snapshot();
    const context = scoreContext(catalogue, now);
    return Promise.all(
      rows.map(async (row) => {
        // People on a related exam (same category) can be their matches too.
        const pool = await this.pool.eligible(null, [row.exam_id], {
          includeInviteOnly: true,
          limit: RULES.supplyPool,
          relatedExamIds: catalogue.relatedExamIds([row.exam_id]),
        });
        const members = pool.filter((m) =>
          (m.answers.exam?.exams ?? []).some((exam) => exam.examId === row.exam_id),
        );
        const shown = pool.filter((m) => m.answers.visibility?.visibility !== 'invite-only');
        const withoutMatches = members.filter(
          (member) =>
            !shown.some(
              (other) =>
                other.user.id !== member.user.id &&
                (scoreMatch(member.answers, other.answers, settings.weights, context, row.exam_id)
                  ?.percent ?? 0) >= settings.minimumScore,
            ),
        ).length;
        return {
          examId: row.exam_id,
          name: catalogue.exam(row.exam_id)?.name ?? row.exam_id,
          candidates: Number(row.candidates),
          withoutMatches,
        };
      }),
    );
  }
}
