// The admin header bell: page sizes and word limits.

export const ADMIN_BELL_RULES = {
  pageSize: 20,
  maxPageSize: 50,
  titleMax: 120,
  bodyMax: 300,
} as const;

export const ADMIN_BELL_ERROR_CODES = {
  notFound: 'admin_notifications.not_found',
} as const;
