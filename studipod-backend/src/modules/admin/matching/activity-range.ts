import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import {
  ADMIN_MATCHING_RULES,
  ROLLING_PERIOD_DAYS,
  type ActivityPeriod,
} from './admin-matching.constants';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** One bar per hour (a single day) or per day (anything longer). */
export type ActivityBucket = 'hour' | 'day';

/** The window Activity counts in: from (inclusive) to (exclusive), split into chart buckets. */
export interface ActivityRange {
  readonly from: Date;
  readonly to: Date;
  readonly bucket: ActivityBucket;
  /** Start of each bucket, oldest first. */
  readonly starts: readonly Date[];
}

type Problem = { field: 'from' | 'to'; issue: string };

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** A real calendar date in YYYY-MM-DD, as midnight UTC; null otherwise. */
function parseDate(value: string | undefined): Date | null {
  if (!value || !DATE_PATTERN.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

function bucketStarts(from: Date, to: Date, bucket: ActivityBucket): Date[] {
  const step = bucket === 'hour' ? HOUR_MS : DAY_MS;
  const starts: Date[] = [];
  for (let time = from.getTime(); time < to.getTime(); time += step) starts.push(new Date(time));
  return starts;
}

function build(from: Date, to: Date): ActivityRange {
  const bucket: ActivityBucket = to.getTime() - from.getTime() <= DAY_MS ? 'hour' : 'day';
  return { from, to, bucket, starts: bucketStarts(from, to, bucket) };
}

function customProblems(from: Date | null, to: Date | null, today: Date): Problem[] {
  const problems: Problem[] = [];
  if (!from) problems.push({ field: 'from', issue: 'invalid' });
  if (!to) problems.push({ field: 'to', issue: 'invalid' });
  if (!from || !to) return problems;
  if (to > today) problems.push({ field: 'to', issue: 'future' });
  if (from > to) problems.push({ field: 'from', issue: 'after_to' });
  const days = (to.getTime() - from.getTime()) / DAY_MS + 1;
  if (days > ADMIN_MATCHING_RULES.maxCustomRangeDays)
    problems.push({ field: 'from', issue: 'too_long' });
  return problems;
}

/**
 * The window for a period. Today runs from midnight UTC to now; the rolling periods cover
 * whole UTC days ending today; custom covers whole days from `from` to `to`, both included,
 * and never past now. Bad custom dates throw VALIDATION_FAILED naming the field.
 */
export function resolveActivityRange(
  period: ActivityPeriod,
  custom: { from?: string; to?: string },
  now: Date,
): ActivityRange {
  const today = startOfUtcDay(now);
  if (period === 'today') return build(today, now);
  if (period !== 'custom') {
    const days = ROLLING_PERIOD_DAYS[period];
    return build(new Date(today.getTime() - (days - 1) * DAY_MS), now);
  }
  const from = parseDate(custom.from);
  const to = parseDate(custom.to);
  const problems = customProblems(from, to, today);
  if (problems.length > 0 || !from || !to) {
    throw new ApiException({
      status: HttpStatus.BAD_REQUEST,
      code: COMMON_ERROR_CODES.validationFailed,
      message: 'Choose a start and end date, with the start on or before the end.',
      details: problems,
    });
  }
  return build(from, new Date(Math.min(to.getTime() + DAY_MS, now.getTime())));
}
