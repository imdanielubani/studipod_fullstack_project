import type { PrismaService } from '../../database/prisma.service';
import {
  examMonthLabel,
  newExamsText,
  newPeopleText,
  weekSummaryText,
} from './scheduled-notices.rules';

// The words of scheduled reminders and digests: exam names (from the catalogue, or the name
// asked for with "Request it"), the exam month, the counts and the weekly summary line.
// Used by NotificationContentService for in-app rows, push and email.

export interface ScheduledLookups {
  /** Catalogue exam names by id. */
  readonly exams: ReadonlyMap<string, string>;
  /** Exam requests by id: the name to show (what it was added as, else what was asked). */
  readonly requests: ReadonlyMap<string, string>;
}

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;
const whole = (value: unknown): number => {
  const parsed = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
};

/** Loads every exam and request the items refer to, in two reads at most. */
export async function loadScheduledLookups(
  prisma: PrismaService,
  items: readonly { readonly data: Readonly<Record<string, unknown>> }[],
): Promise<ScheduledLookups> {
  const examIds = new Set<string>();
  const requestIds = new Set<string>();
  for (const item of items) {
    const examId = str(item.data.examId);
    if (examId) examIds.add(examId);
    const requestId = str(item.data.requestId);
    if (requestId) requestIds.add(requestId);
  }
  const [exams, requests] = await Promise.all([
    examIds.size === 0
      ? Promise.resolve([])
      : prisma.catalogueExam.findMany({
          where: { id: { in: [...examIds] } },
          select: { id: true, name: true },
        }),
    requestIds.size === 0
      ? Promise.resolve([])
      : prisma.catalogueRequest.findMany({
          where: { id: { in: [...requestIds] } },
          select: { id: true, name: true, resultName: true },
        }),
  ]);
  return {
    exams: new Map(exams.map((row) => [row.id, row.name])),
    requests: new Map(requests.map((row) => [row.id, row.resultName ?? row.name])),
  };
}

/** The template fields a scheduled notice adds (empty for every other key). */
export function scheduledFields(
  key: string,
  data: Readonly<Record<string, unknown>>,
  lookups: ScheduledLookups | undefined,
): Record<string, string> {
  const fields: Record<string, string> = {};
  const examId = str(data.examId);
  const requestId = str(data.requestId);
  const examName =
    (examId ? lookups?.exams.get(examId) : undefined) ??
    (requestId ? lookups?.requests.get(requestId) : undefined);
  if (examName) fields.examName = examName;
  const month = str(data.month);
  if (month) fields.examMonth = examMonthLabel(month);
  const days = str(data.days);
  if (days) fields.days = days;
  if (key === 'partner.new-on-exam') fields.newPeople = newPeopleText(whole(data.count));
  if (key === 'exam.new-in-directory' && examName) {
    fields.newExams = newExamsText(examName, whole(data.count));
  }
  if (key === 'account.weekly-summary') {
    const examDays = str(data.examDays);
    fields.weekSummary = weekSummaryText(
      {
        sessions: whole(data.sessions),
        partners: whole(data.partners),
        unread: whole(data.unread),
        examDays: examDays === null ? null : whole(examDays),
      },
      examName ?? null,
    );
  }
  return fields;
}
