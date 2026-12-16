import { STEP_IDS, type StepId } from '../../gateway/onboarding/onboarding.constants';
import type { NotificationChannel } from './notifications.constants';
import type { DigestsRule, ReminderRules, SetupRule } from './reminder-rules';

// Scheduled reminders and digests: who qualifies and when, as pure functions so every rule
// can be tested without a database. The worker (scheduled-notices.service.ts) reads the
// people, asks these functions, claims each notice once in `scheduled_notices` and sends it.

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Day-based notices go between the admin's hour (default 09:00) and 21:00, local time. */
export const SEND_WINDOW_END_HOUR = 21;
/** Countdown days before the exam month starts (the day before has its own notice). */
export const COUNTDOWN_DAYS = [30, 7] as const;
/** A reminder stays due for this long after its time (the worker may have been down). */
export const LATE_GRACE_MS = 2 * DAY_MS;
/** New people on your exam: at most once in this many days. */
export const NEW_PEOPLE_INTERVAL_DAYS = 7;
/** New exams in the directory: exams created within this many days can be announced. */
export const NEW_EXAM_MAX_AGE_DAYS = 14;
/** Weekly summary: the days to an exam are mentioned up to this far ahead. */
export const SUMMARY_EXAM_MAX_DAYS = 365;

export interface LocalNow {
  /** "2026-12-16" in the person's time zone. */
  readonly date: string;
  readonly hour: number;
  /** 0 for Monday to 6 for Sunday. */
  readonly weekday: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The local date, hour and weekday in a time zone (UTC when the zone is unknown or invalid). */
export function localNow(now: Date, timeZone: string | null): LocalNow {
  const read = (zone: string): LocalNow => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    }).formatToParts(now);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? '';
    return {
      date: `${part('year')}-${part('month')}-${part('day')}`,
      hour: Number(part('hour')),
      weekday: Math.max(0, WEEKDAYS.indexOf(part('weekday'))),
    };
  };
  try {
    return read(timeZone ?? 'UTC');
  } catch {
    return read('UTC');
  }
}

/** Inside the daytime window: from the admin's hour to 21:00, local time. */
export function inSendWindow(local: LocalNow, sendAtHour: number): boolean {
  return local.hour >= sendAtHour && local.hour < SEND_WINDOW_END_HOUR;
}

/** Whole calendar days from one "YYYY-MM-DD" to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * The day an exam counts down to. Onboarding stores only the month ("2027-03"), so the
 * countdown uses the 1st of that month and the words say "in March 2027" / "this month".
 */
export function examStartDate(month: string): string | null {
  return MONTH.test(month) ? `${month}-01` : null;
}

/** "March 2027". */
export function examMonthLabel(month: string): string {
  const match = MONTH.exec(month);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export type Countdown = 30 | 7 | 1;

/** 30, 7 or 1 when today (local) is that many days before the exam month starts. */
export function countdownDue(today: string, month: string): Countdown | null {
  const start = examStartDate(month);
  if (!start) return null;
  const days = daysBetween(today, start);
  if (days === 1) return 1;
  return (COUNTDOWN_DAYS as readonly number[]).includes(days) ? (days as Countdown) : null;
}

export type Step = 'first' | 'second';

/**
 * Two reminders after a moment (sign-up, finishing onboarding): the first once `firstMs`
 * has passed, the second once `secondMs` has passed. Each stays due for two days, so a
 * missed run still sends it; nothing is due after the second's grace ends. A first that was
 * never sent is skipped once the second is due.
 */
export function twoStepDue(
  since: Date,
  now: Date,
  firstMs: number,
  secondMs: number,
  sent: ReadonlySet<string>,
): Step | null {
  const elapsed = now.getTime() - since.getTime();
  if (elapsed >= secondMs) {
    return elapsed < secondMs + LATE_GRACE_MS && !sent.has('second') ? 'second' : null;
  }
  if (elapsed >= firstMs) {
    return elapsed < firstMs + LATE_GRACE_MS && !sent.has('first') ? 'first' : null;
  }
  return null;
}

/** Finish setting up: about 24 hours and about 3 days after sign-up (admin timings). */
export function finishSetupDue(
  createdAt: Date,
  now: Date,
  rule: SetupRule,
  sent: ReadonlySet<string>,
): Step | null {
  if (!rule.finishSetup) return null;
  return twoStepDue(
    createdAt,
    now,
    rule.finishSetupFirstHours * HOUR_MS,
    rule.finishSetupSecondDays * DAY_MS,
    sent,
  );
}

/** Availability nudge: 2 and 7 days after finishing onboarding (admin timings). */
export function availabilityDue(
  finishedAt: Date,
  now: Date,
  rule: SetupRule,
  sent: ReadonlySet<string>,
): Step | null {
  if (!rule.availabilityNudge) return null;
  return twoStepDue(
    finishedAt,
    now,
    rule.availabilityFirstDays * DAY_MS,
    rule.availabilitySecondDays * DAY_MS,
    sent,
  );
}

/** Where someone left onboarding: the first step not done yet (welcome when none is). */
export function resumeStep(completedSteps: readonly string[]): StepId {
  const done = new Set(completedSteps);
  return STEP_IDS.find((step) => !done.has(step)) ?? 'welcome';
}

interface StoredAnswers {
  readonly exam?: { readonly exams?: readonly { examId?: unknown; month?: unknown }[] };
  readonly 'exam-days'?: { readonly days?: readonly { date?: unknown }[] };
  readonly location?: { readonly homeCountry?: unknown };
}

export interface ExamChoice {
  readonly examId: string;
  readonly month: string | null;
}

/** The candidate's exams from onboarding (id and month), skipping malformed entries. */
export function examsOf(answers: unknown): ExamChoice[] {
  const exams = (answers as StoredAnswers | null)?.exam?.exams;
  if (!Array.isArray(exams)) return [];
  const choices: ExamChoice[] = [];
  for (const item of exams as readonly unknown[]) {
    const { examId, month } = (item ?? {}) as { examId?: unknown; month?: unknown };
    if (typeof examId !== 'string') continue;
    choices.push({ examId, month: typeof month === 'string' && MONTH.test(month) ? month : null });
  }
  return choices;
}

export function homeCountryOf(answers: unknown): string | null {
  const code = (answers as StoredAnswers | null)?.location?.homeCountry;
  return typeof code === 'string' && code.length === 2 ? code : null;
}

/** Whether any study day (Availability) is today or later. */
export function hasStudyDaysAhead(answers: unknown, today: string): boolean {
  const days = (answers as StoredAnswers | null)?.['exam-days']?.days;
  if (!Array.isArray(days)) return false;
  return (days as readonly unknown[]).some((day) => {
    const date = (day as { date?: unknown } | null)?.date;
    return typeof date === 'string' && date >= today;
  });
}

/** The next exam whose month hasn't ended: its id and the days to the 1st (0 = this month). */
export function nextExam(
  exams: readonly ExamChoice[],
  today: string,
): { examId: string; days: number } | null {
  let best: { examId: string; days: number } | null = null;
  for (const exam of exams) {
    const start = exam.month ? examStartDate(exam.month) : null;
    if (!start) continue;
    const thisMonth = today.slice(0, 7) === exam.month;
    const days = thisMonth ? 0 : daysBetween(today, start);
    if (days < 0 || days > SUMMARY_EXAM_MAX_DAYS) continue;
    if (!best || days < best.days) best = { examId: exam.examId, days };
  }
  return best;
}

/** New people on your exam: due on a day in the window, at most once a week. */
export function newPeopleDue(lastSentAt: Date | null, now: Date, rule: DigestsRule): boolean {
  if (!rule.newPeople) return false;
  if (!lastSentAt) return true;
  return now.getTime() - lastSentAt.getTime() >= NEW_PEOPLE_INTERVAL_DAYS * DAY_MS - 12 * HOUR_MS;
}

/** Who counts as new: joined since the last notice, and within the last week at most. */
export function newPeopleSince(lastSentAt: Date | null, now: Date): Date {
  const weekAgo = new Date(now.getTime() - NEW_PEOPLE_INTERVAL_DAYS * DAY_MS);
  return lastSentAt && lastSentAt > weekAgo ? lastSentAt : weekAgo;
}

/** Weekly summary: Monday (local), in the window. */
export function weeklySummaryDue(local: LocalNow, rule: DigestsRule, sendAtHour: number): boolean {
  return rule.weeklySummary && local.weekday === 0 && inSendWindow(local, sendAtHour);
}

export interface WeekNumbers {
  readonly sessions: number;
  readonly partners: number;
  readonly unread: number;
  /** Days to the next exam month (0 = this month), or null. */
  readonly examDays: number | null;
}

/** Nothing to say: no sessions, no new partners and nothing unread. */
export function hasNews(numbers: WeekNumbers): boolean {
  return numbers.sessions > 0 || numbers.partners > 0 || numbers.unread > 0;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "1 new person" / "3 new people". */
export function newPeopleText(count: number): string {
  return plural(count, 'new person', 'new people');
}

/** "Final FRCA" / "Final FRCA and 2 more exams". */
export function newExamsText(firstName: string, count: number): string {
  if (count <= 1) return firstName;
  return `${firstName} and ${plural(count - 1, 'more exam', 'more exams')}`;
}

/** "2 sessions this week, 1 new partner, 4 unread conversations and 41 days to Final FRCA". */
export function weekSummaryText(numbers: WeekNumbers, examName: string | null): string {
  const parts = [
    plural(numbers.sessions, 'session this week', 'sessions this week'),
    ...(numbers.partners > 0 ? [plural(numbers.partners, 'new partner', 'new partners')] : []),
    ...(numbers.unread > 0
      ? [plural(numbers.unread, 'unread conversation', 'unread conversations')]
      : []),
  ];
  if (numbers.examDays !== null && examName) {
    parts.push(
      numbers.examDays === 0
        ? `${examName} this month`
        : `${plural(numbers.examDays, 'day', 'days')} to ${examName}`,
    );
  }
  if (parts.length === 1) return parts[0] as string;
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) as string}`;
}

/**
 * The administrator's Reminder rules switch for a scheduled notice on one channel: each
 * notice can be turned off, and some channels are off by default (new people by email, new
 * exams and the weekly summary by push). True for every other key.
 */
export function scheduledRuleAllows(
  key: string,
  channel: NotificationChannel,
  rules: Pick<ReminderRules, 'setup' | 'digests'>,
): boolean {
  const { setup, digests } = rules;
  switch (key) {
    case 'account.finish-setup':
      return setup.finishSetup;
    case 'exam.countdown':
    case 'exam.tomorrow':
      return setup.examCountdown;
    case 'account.availability-nudge':
      return setup.availabilityNudge;
    case 'partner.new-on-exam':
      return digests.newPeople && (channel !== 'email' || digests.newPeopleEmail);
    case 'exam.new-in-directory':
      return digests.newExams && (channel !== 'push' || digests.newExamsPush);
    case 'account.weekly-summary':
      return digests.weeklySummary && (channel !== 'push' || digests.weeklySummaryPush);
    default:
      return true;
  }
}
