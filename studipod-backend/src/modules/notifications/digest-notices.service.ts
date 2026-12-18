import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { weekOf } from '../../gateway/home/home-week';
import { timeZoneOf } from './notification-content.service';
import type { ReminderRules } from './reminder-rules';
import { ScheduledNoticeSender } from './scheduled-notice-sender';
import {
  examsOf,
  hasNews,
  inSendWindow,
  localNow,
  NEW_EXAM_MAX_AGE_DAYS,
  NEW_PEOPLE_INTERVAL_DAYS,
  newPeopleDue,
  newPeopleSince,
  nextExam,
  weeklySummaryDue,
  type WeekNumbers,
} from './scheduled-notices.rules';

const DAY_MS = 86_400_000;
const PAGE = 500;
const NO_ID = '00000000-0000-0000-0000-000000000000';
/** Ids per `IN (...)` query: well under Postgres's 65,535 bind parameters. */
const ID_CHUNK = 5_000;

interface Newcomer {
  readonly userId: string;
  readonly finishedAt: Date;
}

interface CandidateRow {
  readonly user_id: string;
  readonly answers: unknown;
}

interface ClaimedExam {
  readonly id: string;
  readonly country_code: string;
}

/**
 * Updates for candidates: new people on their exams (hourly run, at most weekly per
 * person), the weekly summary (Monday morning, local time) and new exams in the Exam
 * directory for their home country (daily). Each once per occasion (scheduled_notices).
 */
@Injectable()
export class DigestNoticesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: ScheduledNoticeSender,
  ) {}

  /**
   * People who started preparing for your exam since the last notice (or the last week):
   * the same people Find partners can show you (finished, active, verified, not invite only,
   * not blocked either way). Names the exam with the most new people.
   */
  async newPeople(rules: ReminderRules, now: Date): Promise<number> {
    const rule = rules.digests;
    if (!rule.newPeople) return 0;
    const weekAgo = new Date(now.getTime() - NEW_PEOPLE_INTERVAL_DAYS * DAY_MS);
    const newcomers = await this.newcomersByExam(weekAgo);
    if (newcomers.size === 0) return 0;
    const examIds = [...newcomers.keys()];
    let sent = 0;
    let after = NO_ID;
    for (;;) {
      const page = await this.prisma.$queryRaw<CandidateRow[]>`
        SELECT o.user_id, o.answers FROM candidate_onboarding o
        JOIN users u ON u.id = o.user_id
        WHERE u.status = 'ACTIVE'
          AND o.finished_at IS NOT NULL
          AND o.user_id > ${after}::uuid
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
            WHERE e ->> 'examId' = ANY(${examIds}::text[])
          )
        ORDER BY o.user_id
        LIMIT ${PAGE}`;
      const due = page.filter((row) =>
        inSendWindow(localNow(now, timeZoneOf(row.answers)), rules.setup.sendAtHour),
      );
      const [last, blocked] = await Promise.all([
        this.lastSent(
          due.map((row) => row.user_id),
          'partner.new-on-exam',
          now,
        ),
        this.blockedPairs(due.map((row) => row.user_id)),
      ]);
      for (const row of due) {
        const lastAt = last.get(row.user_id) ?? null;
        if (!newPeopleDue(lastAt, now, rule)) continue;
        const best = bestExam(row, newcomers, newPeopleSince(lastAt, now), blocked);
        if (!best) continue;
        const ok = await this.sender.send(
          {
            userId: row.user_id,
            key: 'partner.new-on-exam',
            occasion: localNow(now, timeZoneOf(row.answers)).date,
            ref: { examId: best.examId, count: String(best.count) },
            // The next one waits a week from this run.
            at: now,
          },
          rules,
        );
        if (ok) sent += 1;
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.user_id ?? after;
    }
  }

  /** Monday morning (local): the week ahead, new partners, unread and days to the exam. */
  async weeklySummary(rules: ReminderRules, now: Date): Promise<number> {
    const rule = rules.digests;
    if (!rule.weeklySummary) return 0;
    // Somewhere on Earth it is Monday only from Sunday 10:00 to Tuesday 14:00 UTC.
    if (![0, 1, 2].includes(now.getUTCDay())) return 0;
    let sent = 0;
    let after = NO_ID;
    for (;;) {
      const page = await this.prisma.$queryRaw<CandidateRow[]>`
        SELECT o.user_id, o.answers FROM candidate_onboarding o
        JOIN users u ON u.id = o.user_id
        WHERE u.status = 'ACTIVE' AND o.finished_at IS NOT NULL AND o.user_id > ${after}::uuid
        ORDER BY o.user_id
        LIMIT ${PAGE}`;
      for (const row of page) {
        const timeZone = timeZoneOf(row.answers);
        const local = localNow(now, timeZone);
        if (!weeklySummaryDue(local, rule, rules.setup.sendAtHour)) continue;
        const exam = nextExam(examsOf(row.answers), local.date);
        const numbers = await this.weekNumbers(row.user_id, timeZone, now, exam?.days ?? null);
        if (!hasNews(numbers)) continue;
        const ok = await this.sender.send(
          {
            userId: row.user_id,
            key: 'account.weekly-summary',
            occasion: local.date,
            ref: {
              sessions: String(numbers.sessions),
              partners: String(numbers.partners),
              unread: String(numbers.unread),
              ...(exam ? { examId: exam.examId, examDays: String(exam.days) } : {}),
            },
          },
          rules,
        );
        if (ok) sent += 1;
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.user_id ?? after;
    }
  }

  /**
   * Exams published in the last 14 days and not announced yet: each is claimed once, then
   * candidates whose home country it is in hear about it (one notice per person per day,
   * leaving out exams they already have or asked for).
   */
  async newExams(rules: ReminderRules, now: Date): Promise<number> {
    if (!rules.digests.newExams) return 0;
    const byCountry = groupByCountry(await this.claimFreshExams(now));
    let sent = 0;
    for (const [country, examIds] of byCountry) {
      sent += await this.tellCountry(country, examIds, rules, now);
    }
    return sent;
  }

  /**
   * Claims every fresh exam in one statement: only rows still unclaimed are marked, so an
   * exam added meanwhile or claimed by another run is never counted twice. Directory order.
   */
  private claimFreshExams(now: Date): Promise<ClaimedExam[]> {
    const since = new Date(now.getTime() - NEW_EXAM_MAX_AGE_DAYS * DAY_MS);
    return this.prisma.$queryRaw<ClaimedExam[]>`
      WITH claimed AS (
        UPDATE catalogue_exams SET directory_notified_at = ${now}
        WHERE status = 'LIVE' AND directory_notified_at IS NULL AND created_at >= ${since}
        RETURNING id, country_code, sort_order, name
      )
      SELECT id, country_code FROM claimed ORDER BY sort_order, name`;
  }

  private async tellCountry(
    country: string,
    examIds: readonly string[],
    rules: ReminderRules,
    now: Date,
  ): Promise<number> {
    const asked = await this.askedFor(examIds);
    const fresh = new Set(examIds);
    let sent = 0;
    let after = NO_ID;
    for (;;) {
      const page = await this.prisma.$queryRaw<CandidateRow[]>`
        SELECT o.user_id, o.answers FROM candidate_onboarding o
        JOIN users u ON u.id = o.user_id
        WHERE u.status = 'ACTIVE'
          AND o.finished_at IS NOT NULL
          AND o.answers -> 'location' ->> 'homeCountry' = ${country}
          AND o.user_id > ${after}::uuid
        ORDER BY o.user_id
        LIMIT ${PAGE}`;
      for (const row of page) {
        const news = newsFor(row, examIds, fresh, asked.get(row.user_id));
        if (!news) continue;
        const ok = await this.sender.send(
          {
            userId: row.user_id,
            key: 'exam.new-in-directory',
            occasion: now.toISOString().slice(0, 10),
            ref: { examId: news.first, count: String(news.count) },
          },
          rules,
        );
        if (ok) sent += 1;
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.user_id ?? after;
    }
  }

  /** Person → the new exams they asked for (in chunks, so 50,000 new exams stay within bind limits). */
  private async askedFor(examIds: readonly string[]): Promise<Map<string, Set<string>>> {
    const asked = new Map<string, Set<string>>();
    for (let i = 0; i < examIds.length; i += ID_CHUNK) {
      const rows = await this.prisma.catalogueRequestAsker.findMany({
        where: { request: { resultId: { in: examIds.slice(i, i + ID_CHUNK) } } },
        select: { userId: true, request: { select: { resultId: true } } },
      });
      for (const row of rows) {
        if (!row.request.resultId) continue;
        const ids = asked.get(row.userId) ?? new Set<string>();
        ids.add(row.request.resultId);
        asked.set(row.userId, ids);
      }
    }
    return asked;
  }

  /** Exam id → people Find partners can show who finished onboarding since `since`. */
  private async newcomersByExam(since: Date): Promise<Map<string, Newcomer[]>> {
    const rows = await this.prisma.$queryRaw<
      { exam_id: string; user_id: string; finished_at: Date }[]
    >`
      SELECT DISTINCT e ->> 'examId' AS exam_id, o.user_id, o.finished_at
      FROM candidate_onboarding o
      JOIN users u ON u.id = o.user_id
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
      WHERE o.finished_at >= ${since}
        AND u.status = 'ACTIVE'
        AND u.email_verified_at IS NOT NULL
        AND COALESCE(o.answers -> 'visibility' ->> 'visibility', 'same-exam') <> 'invite-only'
        AND e ->> 'examId' IS NOT NULL`;
    const byExam = new Map<string, Newcomer[]>();
    for (const row of rows) {
      const list = byExam.get(row.exam_id) ?? [];
      list.push({ userId: row.user_id, finishedAt: row.finished_at });
      byExam.set(row.exam_id, list);
    }
    return byExam;
  }

  /** When each person last got this notice (within the last interval and a half). */
  private async lastSent(
    userIds: readonly string[],
    key: string,
    now: Date,
  ): Promise<Map<string, Date>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.prisma.scheduledNotice.findMany({
      where: {
        userId: { in: [...userIds] },
        key,
        createdAt: { gte: new Date(now.getTime() - 2 * NEW_PEOPLE_INTERVAL_DAYS * DAY_MS) },
      },
      select: { userId: true, createdAt: true },
    });
    const last = new Map<string, Date>();
    for (const row of rows) {
      const seen = last.get(row.userId);
      if (!seen || row.createdAt > seen) last.set(row.userId, row.createdAt);
    }
    return last;
  }

  /** "a|b" for every block made by or against these people. */
  private async blockedPairs(userIds: readonly string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const rows = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: { in: [...userIds] } }, { blockedId: { in: [...userIds] } }],
      },
      select: { blockerId: true, blockedId: true },
    });
    const pairs = new Set<string>();
    for (const row of rows) {
      pairs.add(`${row.blockerId}|${row.blockedId}`);
      pairs.add(`${row.blockedId}|${row.blockerId}`);
    }
    return pairs;
  }

  private async weekNumbers(
    userId: string,
    timeZone: string | null,
    now: Date,
    examDays: number | null,
  ): Promise<WeekNumbers> {
    const week = weekOf(now, timeZone);
    const [sessions, partners, unread] = await Promise.all([
      this.prisma.studySessionParticipant.count({
        where: {
          userId,
          response: 'ACCEPTED',
          leftAt: null,
          session: {
            status: { in: ['CONFIRMED', 'COMPLETED'] },
            startsAt: { gte: week.startsAt, lt: week.endsAt },
          },
        },
      }),
      this.prisma.partnership.count({
        where: {
          endedAt: null,
          createdAt: { gte: new Date(now.getTime() - 7 * DAY_MS) },
          OR: [{ userAId: userId }, { userBId: userId }],
        },
      }),
      this.unreadConversations(userId),
    ]);
    return { sessions, partners, unread, examDays };
  }

  /** Conversations with messages this person hasn't read (not archived, not requests). */
  private async unreadConversations(userId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count
      FROM conversation_members cm
      JOIN conversations c ON c.id = cm.conversation_id
      WHERE cm.user_id = ${userId}::uuid
        AND cm.archived_at IS NULL
        AND NOT (c.requester_id IS NOT NULL AND c.requester_id <> ${userId}::uuid AND c.accepted_at IS NULL)
        AND EXISTS (
          SELECT 1 FROM messages m
          WHERE m.conversation_id = cm.conversation_id
            AND m.sender_id <> ${userId}::uuid
            AND m.deleted_at IS NULL
            AND m.removed_at IS NULL
            AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)
        )`;
    return Number(rows[0]?.count ?? 0);
  }
}

/**
 * The exam with the most new people for this person, and how many. Same exam only: people
 * on a related exam (same category) don't count, though Find partners lists them, because
 * the notice says they are preparing for "your exam" and names it. With up to 1000 exams
 * this is one map lookup per exam.
 */
export function bestExam(
  row: CandidateRow,
  newcomers: ReadonlyMap<string, readonly Newcomer[]>,
  since: Date,
  blocked: ReadonlySet<string>,
): { examId: string; count: number } | null {
  let best: { examId: string; count: number } | null = null;
  for (const { examId } of examsOf(row.answers)) {
    const count = (newcomers.get(examId) ?? []).filter(
      (person) =>
        person.userId !== row.user_id &&
        person.finishedAt > since &&
        !blocked.has(`${row.user_id}|${person.userId}`),
    ).length;
    if (count > 0 && (!best || count > best.count)) best = { examId, count };
  }
  return best;
}

/** Claimed exams by country, keeping their directory order. */
export function groupByCountry(exams: readonly ClaimedExam[]): Map<string, string[]> {
  const byCountry = new Map<string, string[]>();
  for (const exam of exams) {
    const ids = byCountry.get(exam.country_code) ?? [];
    ids.push(exam.id);
    byCountry.set(exam.country_code, ids);
  }
  return byCountry;
}

/**
 * The first new exam this person doesn't have or asked for, and how many there are. Counts
 * by subtraction, so with 50,000 new exams each person costs their own few exams, not 50,000.
 */
export function newsFor(
  row: CandidateRow,
  examIds: readonly string[],
  fresh: ReadonlySet<string>,
  asked: ReadonlySet<string> | undefined,
): { first: string; count: number } | null {
  const known = new Set<string>();
  for (const { examId } of examsOf(row.answers)) if (fresh.has(examId)) known.add(examId);
  for (const id of asked ?? []) if (fresh.has(id)) known.add(id);
  const count = examIds.length - known.size;
  if (count <= 0) return null;
  const first = examIds.find((id) => !known.has(id));
  return first ? { first, count } : null;
}
