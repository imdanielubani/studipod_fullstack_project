/** Matching in the admin dashboard. */
export const ADMIN_MATCHING_AUDIT = {
  settingsUpdated: 'admin.matching.settings_updated',
} as const;

export const ACTIVITY_PERIODS = ['today', '7d', '30d', '90d', 'custom'] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];
export type RollingPeriod = Exclude<ActivityPeriod, 'today' | 'custom'>;
export const ROLLING_PERIOD_DAYS: Record<RollingPeriod, number> = { '7d': 7, '30d': 30, '90d': 90 };

export const REQUEST_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'withdrawn',
  'expired',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const ADMIN_MATCHING_RULES = {
  searchMaxLength: 100,
  maxPageSize: 100,
  defaultPageSize: 25,
  exportMaxRows: 5000,
  /** Exams listed under supply, most candidates first. */
  supplyExams: 20,
  /** Candidates per exam read for supply (people without matches). */
  supplyPool: 200,
  /** Longest custom Activity range, in days (both ends included). */
  maxCustomRangeDays: 366,
  /** Latest requests on a user’s Matching tab. */
  userRequests: 20,
} as const;
