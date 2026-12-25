import type { LegalSummary } from '../api/contract';

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const DAY_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "20 Dec 2026". */
export const formatDay = (iso: string): string => DAY.format(new Date(iso));
/** "20 Dec 2026, 09:00". */
export const formatDayTime = (iso: string): string => DAY_TIME.format(new Date(iso));

/** "Edited 20 Dec 2026 by Amara Obi", or "Starting text" before anyone edits it. */
export function editedLine(row: Pick<LegalSummary, 'draftUpdatedAt' | 'draftUpdatedBy'>): string {
  return row.draftUpdatedBy
    ? `Edited ${formatDay(row.draftUpdatedAt)} by ${row.draftUpdatedBy}`
    : 'Starting text, not edited yet';
}

export const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

/** "12.4 KB of 100 KB". */
export function sizeLine(bytes: number, maxBytes: number): string {
  const kb = (value: number) => `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`;
  return `${kb(bytes)} of ${kb(maxBytes)}`;
}
