import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { timeZoneOf } from './notification-content.service';
import type { ReminderRules } from './reminder-rules';
import { ScheduledNoticeSender } from './scheduled-notice-sender';
import {
  availabilityDue,
  countdownDue,
  examsOf,
  finishSetupDue,
  hasStudyDaysAhead,
  inSendWindow,
  LATE_GRACE_MS,
  localNow,
  resumeStep,
} from './scheduled-notices.rules';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** People read per page, so one run never loads everyone. */
const PAGE = 500;

/**
 * Getting-started reminders, run hourly by the worker: finish setting up (after sign-up),
 * the exam countdown (30 and 7 days before the exam month, and the day before), and the
 * availability nudge (after finishing onboarding without study days). Each goes in the
 * person's daytime window (Reminder rules › Getting started), once per occasion.
 */
@Injectable()
export class SetupRemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: ScheduledNoticeSender,
  ) {}

  /** Signed up, not finished onboarding: about 24 hours and 3 days after sign-up. */
  async finishSetup(rules: ReminderRules, now: Date): Promise<number> {
    const rule = rules.setup;
    if (!rule.finishSetup) return 0;
    const newest = new Date(now.getTime() - rule.finishSetupFirstHours * HOUR_MS);
    const oldest = new Date(now.getTime() - rule.finishSetupSecondDays * DAY_MS - LATE_GRACE_MS);
    let sent = 0;
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          onboardingCompletedAt: null,
          createdAt: { gt: oldest, lte: newest },
          ...(after ? { id: { gt: after } } : {}),
        },
        orderBy: { id: 'asc' },
        take: PAGE,
        select: {
          id: true,
          createdAt: true,
          emailVerifiedAt: true,
          onboarding: { select: { answers: true, completedSteps: true } },
          scheduledNotices: { where: { key: 'account.finish-setup' }, select: { occasion: true } },
        },
      });
      for (const person of page) {
        const local = localNow(now, timeZoneOf(person.onboarding?.answers));
        if (!inSendWindow(local, rule.sendAtHour)) continue;
        const done = new Set(person.scheduledNotices.map((row) => row.occasion));
        const which = finishSetupDue(person.createdAt, now, rule, done);
        if (!which) continue;
        const ok = await this.sender.send(
          {
            userId: person.id,
            key: 'account.finish-setup',
            occasion: which,
            ref: { which, step: resumeStep(person.onboarding?.completedSteps ?? []) },
            // Unverified addresses get the verification reminders instead.
            ...(person.emailVerifiedAt ? {} : { without: ['email'] as const }),
          },
          rules,
        );
        if (ok) sent += 1;
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.id;
    }
  }

  /**
   * 30 and 7 days before an exam month starts, and the day before. Only the months whose 1st
   * is one of those days away (around today, in any time zone) are read.
   */
  async examCountdown(rules: ReminderRules, now: Date): Promise<number> {
    const rule = rules.setup;
    if (!rule.examCountdown) return 0;
    const months = countdownMonths(now);
    if (months.length === 0) return 0;
    let sent = 0;
    let after = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const page = await this.prisma.$queryRaw<{ user_id: string; answers: unknown }[]>`
        SELECT o.user_id, o.answers FROM candidate_onboarding o
        JOIN users u ON u.id = o.user_id
        WHERE u.status = 'ACTIVE'
          AND o.finished_at IS NOT NULL
          AND o.user_id > ${after}::uuid
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
            WHERE e ->> 'month' = ANY(${months}::text[])
          )
        ORDER BY o.user_id
        LIMIT ${PAGE}`;
      for (const row of page) {
        const local = localNow(now, timeZoneOf(row.answers));
        if (!inSendWindow(local, rule.sendAtHour)) continue;
        for (const exam of examsOf(row.answers)) {
          const days = exam.month ? countdownDue(local.date, exam.month) : null;
          if (!days || !exam.month) continue;
          const ok = await this.sender.send(
            {
              userId: row.user_id,
              key: days === 1 ? 'exam.tomorrow' : 'exam.countdown',
              occasion: `${exam.examId}:${exam.month}:${days}`,
              ref: { examId: exam.examId, month: exam.month, days: String(days) },
            },
            rules,
          );
          if (ok) sent += 1;
        }
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.user_id ?? after;
    }
  }

  /** Finished onboarding with no study days ahead: 2 and 7 days after finishing. */
  async availabilityNudge(rules: ReminderRules, now: Date): Promise<number> {
    const rule = rules.setup;
    if (!rule.availabilityNudge) return 0;
    const newest = new Date(now.getTime() - rule.availabilityFirstDays * DAY_MS);
    const oldest = new Date(now.getTime() - rule.availabilitySecondDays * DAY_MS - LATE_GRACE_MS);
    let sent = 0;
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.candidateOnboarding.findMany({
        where: {
          finishedAt: { gt: oldest, lte: newest },
          user: { status: 'ACTIVE' },
          ...(after ? { userId: { gt: after } } : {}),
        },
        orderBy: { userId: 'asc' },
        take: PAGE,
        select: {
          userId: true,
          finishedAt: true,
          answers: true,
          user: {
            select: {
              scheduledNotices: {
                where: { key: 'account.availability-nudge' },
                select: { occasion: true },
              },
            },
          },
        },
      });
      for (const row of page) {
        const local = localNow(now, timeZoneOf(row.answers));
        if (!row.finishedAt || !inSendWindow(local, rule.sendAtHour)) continue;
        if (hasStudyDaysAhead(row.answers, local.date)) continue;
        const done = new Set(row.user.scheduledNotices.map((notice) => notice.occasion));
        const which = availabilityDue(row.finishedAt, now, rule, done);
        if (!which) continue;
        const ok = await this.sender.send(
          {
            userId: row.userId,
            key: 'account.availability-nudge',
            occasion: which,
            ref: { which },
          },
          rules,
        );
        if (ok) sent += 1;
      }
      if (page.length < PAGE) return sent;
      after = page.at(-1)?.userId;
    }
  }
}

/**
 * Exam months ("2027-03") whose 1st is 30, 7 or 1 days after yesterday, today or tomorrow
 * (UTC): every local "today" on Earth is one of those three days.
 */
export function countdownMonths(now: Date): string[] {
  const months = new Set<string>();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (const shift of [-1, 0, 1]) {
    for (const days of [30, 7, 1]) {
      const date = new Date(today + (shift + days) * DAY_MS);
      if (date.getUTCDate() === 1) months.add(date.toISOString().slice(0, 7));
    }
  }
  return [...months].sort();
}
