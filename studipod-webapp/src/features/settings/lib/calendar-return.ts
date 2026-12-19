import { CALENDAR_PROVIDERS, type CalendarProvider } from '../api/account/contract';

/**
 * The query the API's calendar callback adds when it sends the browser back:
 * `?calendar=google&status=connected`, or `status=error&reason=denied`.
 */
export const CALENDAR_RETURN_PARAMS = ['calendar', 'status', 'reason'] as const;

export const CALENDAR_RETURN_REASONS = [
  'denied',
  'expired',
  'permission',
  'failed',
  'unavailable',
] as const;
export type CalendarReturnReason = (typeof CALENDAR_RETURN_REASONS)[number];

export type CalendarReturn =
  | { provider: CalendarProvider; outcome: 'connected' }
  | { provider: CalendarProvider; outcome: 'error'; reason: CalendarReturnReason };

type Params = { get(name: string): string | null };

/** What the provider answered, or null when the address isn't a calendar return. */
export function parseCalendarReturn(params: Params): CalendarReturn | null {
  const provider = CALENDAR_PROVIDERS.find((entry) => entry === params.get('calendar'));
  if (!provider) return null;
  const status = params.get('status');
  if (status === 'connected') return { provider, outcome: 'connected' };
  if (status !== 'error') return null;
  const reason =
    CALENDAR_RETURN_REASONS.find((entry) => entry === params.get('reason')) ?? 'failed';
  return { provider, outcome: 'error', reason };
}

/** The same query without the calendar return, so a reload doesn't show the toast again. */
export function withoutCalendarReturn(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of CALENDAR_RETURN_PARAMS) params.delete(name);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
