import { PERIODS, type ActivityQuery, type Period } from '../api/contract';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Longest custom range, in days with both ends included (the backend applies the same). */
export const MAX_CUSTOM_RANGE_DAYS = 366;

export const DEFAULT_PERIOD: Period = '30d';

export const PERIOD_LABELS: Record<Period, { label: string; short: string }> = {
  today: { label: 'Today', short: 'Today' },
  '7d': { label: 'Last 7 days', short: '7d' },
  '30d': { label: 'Last 30 days', short: '30d' },
  '90d': { label: 'Last 90 days', short: '90d' },
  custom: { label: 'Custom range', short: 'Custom' },
};

export const isPeriod = (value: string | null): value is Period =>
  value !== null && (PERIODS as ReadonlyArray<string>).includes(value);

/** Today's date in UTC as YYYY-MM-DD: Activity counts whole UTC days. */
export function todayUtc(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** A real calendar date in YYYY-MM-DD, as midnight UTC; null otherwise. */
function parseDate(value: string | undefined): Date | null {
  if (!value || !DATE_PATTERN.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

export type RangeErrors = { from?: string; to?: string };

/** What's wrong with a custom range, by field, in the words the form shows. */
export function customRangeErrors(from: string, to: string, now = new Date()): RangeErrors {
  const start = parseDate(from);
  const end = parseDate(to);
  const errors: RangeErrors = {};
  if (!start) errors.from = 'Choose a start date.';
  if (!end) errors.to = 'Choose an end date.';
  if (!start || !end) return errors;
  if (end.getTime() > Date.parse(`${todayUtc(now)}T00:00:00.000Z`)) {
    errors.to = 'The end date can’t be in the future.';
  }
  if (start > end) errors.from = 'The start date must be on or before the end date.';
  else if ((end.getTime() - start.getTime()) / DAY_MS + 1 > MAX_CUSTOM_RANGE_DAYS) {
    errors.from = `Choose ${MAX_CUSTOM_RANGE_DAYS} days or fewer.`;
  }
  return errors;
}

/** The server's VALIDATION_FAILED issues for from and to, in the form's words. */
export function rangeIssueMessage(field: 'from' | 'to', issue: string): string {
  if (issue === 'future') return 'The end date can’t be in the future.';
  if (issue === 'after_to') return 'The start date must be on or before the end date.';
  if (issue === 'too_long') return `Choose ${MAX_CUSTOM_RANGE_DAYS} days or fewer.`;
  return field === 'from' ? 'Choose a start date.' : 'Choose an end date.';
}

/** The query for the page's address; a custom range only once both dates are valid. */
export function activityQueryFrom(params: URLSearchParams, now = new Date()): ActivityQuery | null {
  const requested = params.get('period');
  const period = isPeriod(requested) ? requested : DEFAULT_PERIOD;
  if (period !== 'custom') return { period };
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  return Object.keys(customRangeErrors(from, to, now)).length === 0 ? { period, from, to } : null;
}

/** The chart buckets for a query: hours for a single day, days otherwise (as the backend). */
export function activityBuckets(
  query: ActivityQuery,
  now = new Date(),
): { bucket: 'hour' | 'day'; from: Date; to: Date; starts: Date[] } {
  const today = Date.parse(`${todayUtc(now)}T00:00:00.000Z`);
  let from = today;
  let to = now.getTime();
  if (query.period === '7d' || query.period === '30d' || query.period === '90d') {
    from = today - (Number.parseInt(query.period, 10) - 1) * DAY_MS;
  } else if (query.period === 'custom' && query.from && query.to) {
    from = Date.parse(`${query.from}T00:00:00.000Z`);
    to = Math.min(Date.parse(`${query.to}T00:00:00.000Z`) + DAY_MS, now.getTime());
  }
  const bucket = to - from <= DAY_MS ? 'hour' : 'day';
  const step = bucket === 'hour' ? HOUR_MS : DAY_MS;
  const starts: Date[] = [];
  for (let time = from; time < to; time += step) starts.push(new Date(time));
  return { bucket, from: new Date(from), to: new Date(to), starts };
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "1 Nov 2026 to 30 Nov 2026", or one date when both ends match. */
export function formatRange(from: string, to: string): string {
  const start = dateFormat.format(new Date(`${from}T00:00:00.000Z`));
  const end = dateFormat.format(new Date(`${to}T00:00:00.000Z`));
  return from === to ? start : `${start} to ${end}`;
}
