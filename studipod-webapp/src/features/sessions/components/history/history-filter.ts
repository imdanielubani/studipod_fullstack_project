import { personOf, type HistoryOutcome, type PastSession } from '../../lib/sample-sessions';

export const HISTORY_FILTERS = ['all', 'completed', 'cancelled', 'noShow', 'declined'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

/** Rows per page of History. */
export const HISTORY_PAGE_SIZE = 8;

/** Requests nobody answered sit with the declined ones. */
function matches(filter: HistoryFilter, outcome: HistoryOutcome): boolean {
  if (filter === 'all') return true;
  return filter === 'declined'
    ? outcome === 'declined' || outcome === 'expired'
    : outcome === filter;
}

/** How many past sessions each filter chip would show. */
export function historyCounts(history: readonly PastSession[]): Record<HistoryFilter, number> {
  const count = (filter: HistoryFilter) =>
    history.filter((entry) => matches(filter, entry.outcome)).length;
  return {
    all: history.length,
    completed: count('completed'),
    cancelled: count('cancelled'),
    noShow: count('noShow'),
    declined: count('declined'),
  };
}

/** Sessions for the chosen outcome whose subject or partner's name contains the search. */
export function filterHistory(
  history: readonly PastSession[],
  filter: HistoryFilter,
  query: string,
): PastSession[] {
  const needle = query.trim().toLocaleLowerCase('en-GB');
  return history.filter((entry) => {
    if (!matches(filter, entry.outcome)) return false;
    if (!needle) return true;
    const haystack = `${entry.subject} ${personOf(entry.partnerId).name}`.toLocaleLowerCase(
      'en-GB',
    );
    return haystack.includes(needle);
  });
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
}

export function pageOf<T>(rows: readonly T[], page: number): T[] {
  const start = (page - 1) * HISTORY_PAGE_SIZE;
  return rows.slice(start, start + HISTORY_PAGE_SIZE);
}
