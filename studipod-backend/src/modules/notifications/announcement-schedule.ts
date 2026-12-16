import type { Prisma } from '../../database/prisma/generated/client';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';

// Announcements: when they may go. Used when an administrator confirms one (send now or at
// a chosen time) and again by the worker when a scheduled one starts.

/** Serialises confirmations and starts, so two can't both claim the same 10 minutes. */
export const ANNOUNCEMENT_LOCK = 'announcements:confirm';

/** Statuses of announcements that started sending (failed ones count: they went out). */
export const STARTED_STATUSES = ['queued', 'sending', 'sent', 'failed'] as const;

/** The times that matter to the 10-minute rule, from an announcement row. */
export interface SendingTimes {
  readonly status: string;
  readonly scheduledAt: Date | null;
  readonly startedAt: Date | null;
  readonly confirmedAt: Date | null;
}

/**
 * When an announcement sends (or sent): when it started, else its scheduled time while it
 * waits, else when it was confirmed (rows from before scheduling existed). Null for ones
 * that never will (waiting for the code, cancelled, or failed before it was queued).
 */
export function sendingTime(row: SendingTimes): Date | null {
  if (row.status === 'awaiting-code' || row.status === 'cancelled') return null;
  if (row.status === 'scheduled') return row.scheduledAt;
  return row.startedAt ?? row.confirmedAt;
}

/**
 * Two announcements can't start within 10 minutes of each other. Returns null when `at` is
 * free, or the earliest free time after it (each clash moves it to 10 minutes after the
 * other one, which may then clash with a later one).
 */
export function nextFreeTime(taken: readonly Date[], at: Date): Date | null {
  const times = [...taken].sort((a, b) => a.getTime() - b.getTime());
  let candidate = at.getTime();
  for (const time of times) {
    if (Math.abs(time.getTime() - candidate) < RULES.announcementIntervalMs) {
      candidate = time.getTime() + RULES.announcementIntervalMs;
    }
  }
  return candidate === at.getTime() ? null : new Date(candidate);
}

/** The earliest and latest time an announcement may be scheduled for. */
export function scheduleWindow(now: Date): { readonly earliest: Date; readonly latest: Date } {
  return {
    earliest: new Date(now.getTime() + RULES.announcementScheduleMinLeadMs),
    latest: new Date(now.getTime() + RULES.announcementScheduleMaxAheadMs),
  };
}

export function isWithinScheduleWindow(at: Date, now: Date): boolean {
  const { earliest, latest } = scheduleWindow(now);
  return at >= earliest && at <= latest;
}

/**
 * Sending times of other announcements from 10 minutes before `at` onwards: started ones
 * and, unless `startedOnly`, scheduled ones still waiting.
 */
export async function takenTimes(
  client: Prisma.TransactionClient,
  at: Date,
  options: { readonly exceptId?: string; readonly startedOnly?: boolean } = {},
): Promise<Date[]> {
  const from = new Date(at.getTime() - RULES.announcementIntervalMs);
  const started = { in: [...STARTED_STATUSES] };
  const rows = await client.announcement.findMany({
    where: {
      ...(options.exceptId ? { id: { not: options.exceptId } } : {}),
      OR: [
        ...(options.startedOnly ? [] : [{ status: 'scheduled', scheduledAt: { gt: from } }]),
        { status: started, startedAt: { gt: from } },
        { status: started, startedAt: null, confirmedAt: { gt: from } },
      ],
    },
    select: { status: true, scheduledAt: true, startedAt: true, confirmedAt: true },
  });
  return rows.map(sendingTime).filter((time): time is Date => time !== null);
}
