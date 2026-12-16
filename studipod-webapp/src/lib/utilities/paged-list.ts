/**
 * Long lists (a candidate may prepare for up to 1000 exams) are never rendered whole: they
 * show a first page and grow a page at a time with "Show more". A list only one longer than
 * the first page is shown whole: a button that hides a single item saves no room.
 */
export type PagedList<T> = {
  shown: readonly T[];
  /** How many the next "Show more" adds; 0 when everything shows. */
  next: number;
  /** Everything shows after more than the first page: "Show fewer" is offered. */
  canShowFewer: boolean;
};

export function pagedList<T>(
  items: readonly T[],
  shownCount: number,
  pageSize: number,
): PagedList<T> {
  const count = items.length <= pageSize + 1 ? items.length : Math.max(pageSize, shownCount);
  const shown = items.slice(0, count);
  const remaining = items.length - shown.length;
  return {
    shown,
    next: Math.min(pageSize, remaining),
    canShowFewer: remaining === 0 && items.length > pageSize + 1,
  };
}
