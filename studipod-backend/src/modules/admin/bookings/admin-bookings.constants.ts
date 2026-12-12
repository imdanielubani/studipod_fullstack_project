/** Bookings in the admin dashboard. */
export const ADMIN_BOOKINGS_AUDIT = {
  settingsUpdated: 'admin.bookings.settings_updated',
  sessionCancelled: 'admin.bookings.session_cancelled',
  noShowReversed: 'admin.bookings.no_show_reversed',
  lateCancellationCleared: 'admin.bookings.late_cancellation_cleared',
  disputeResolved: 'admin.bookings.dispute_resolved',
  restrictionAdded: 'admin.bookings.restriction_added',
  restrictionLifted: 'admin.bookings.restriction_lifted',
} as const;

export const SESSION_TABS = ['upcoming', 'requests', 'inProgress', 'history'] as const;
export type SessionTab = (typeof SESSION_TABS)[number];

export const DISPUTE_FILTERS = ['open', 'resolved'] as const;
export type DisputeFilter = (typeof DISPUTE_FILTERS)[number];

export const DISPUTE_OUTCOMES = ['upheld', 'reversed'] as const;
export type DisputeOutcome = (typeof DISPUTE_OUTCOMES)[number];

export const ADMIN_BOOKINGS_RULES = {
  searchMaxLength: 100,
  maxPageSize: 100,
  defaultPageSize: 20,
  noteMax: 500,
  maxRestrictionDays: 90,
  /** Latest sessions on a user's Sessions tab. */
  userRecent: 20,
} as const;

export const ADMIN_BOOKINGS_ERROR_CODES = {
  invalidState: 'bookings.invalid_state',
} as const;
