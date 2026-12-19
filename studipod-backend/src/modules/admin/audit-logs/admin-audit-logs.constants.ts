export const AUDIT_LOG_RULES = {
  pageSize: 20,
  maxPageSize: 50,
  maxPage: 500,
  searchMaxLength: 100,
  /** Rows in one CSV export; the newest are kept when more match. */
  exportMaxRows: 10_000,
  exportBatchSize: 500,
  /** Administrators offered in the filter (everyone who appears in the log). */
  filterAdministratorsMax: 500,
} as const;
