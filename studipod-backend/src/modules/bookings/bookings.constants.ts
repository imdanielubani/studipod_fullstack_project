// Study sessions (webapp Sessions, admin Bookings): wire values, rules and their limits.

export const SESSION_STATUSES = [
  'proposed',
  'confirmed',
  'completed',
  'cancelled',
  'declined',
  'expired',
  'noShow',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const SESSION_PHASES = ['upcoming', 'inProgress', 'past'] as const;
export type SessionPhase = (typeof SESSION_PHASES)[number];

export const VISIBILITIES = ['private', 'group', 'open'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const SESSION_KINDS = ['booked', 'instant'] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/** Reasons a candidate can give; "admin" is only set by an administrator. */
export const CANDIDATE_CANCEL_REASONS = ['cameUp', 'unwell', 'work', 'other'] as const;
export const CANCEL_REASONS = [...CANDIDATE_CANCEL_REASONS, 'admin'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export type ParticipantRole = 'organiser' | 'invitee';
export type ParticipantResponse = 'pending' | 'accepted' | 'declined';

export const TIMELINE_KINDS = [
  'proposed',
  'confirmed',
  'newTimeProposed',
  'newTimeAccepted',
  'declined',
  'withdrawn',
  'cancelled',
  'expired',
  'completed',
  'noShow',
  'noShowReversed',
  'lateCancellationCleared',
  'disputed',
  'disputeResolved',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

export const DB_STATUS = {
  proposed: 'PROPOSED',
  confirmed: 'CONFIRMED',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
  declined: 'DECLINED',
  expired: 'EXPIRED',
  noShow: 'NO_SHOW',
} as const satisfies Record<SessionStatus, string>;

export const STATUS_FROM_DB: Record<string, SessionStatus> = Object.fromEntries(
  Object.entries(DB_STATUS).map(([wire, db]) => [db, wire as SessionStatus]),
);

/** Sessions that are over, one way or another. */
export const FINISHED_DB_STATUSES = [
  'COMPLETED',
  'CANCELLED',
  'DECLINED',
  'EXPIRED',
  'NO_SHOW',
] as const;

export const DB_VISIBILITY = {
  private: 'PRIVATE',
  group: 'GROUP',
  open: 'OPEN',
} as const satisfies Record<Visibility, string>;

export const DB_KIND = { booked: 'BOOKED', instant: 'INSTANT' } as const satisfies Record<
  SessionKind,
  string
>;

export const DB_CANCEL_REASON = {
  cameUp: 'CAME_UP',
  unwell: 'UNWELL',
  work: 'WORK',
  other: 'OTHER',
  admin: 'ADMIN',
} as const satisfies Record<CancelReason, string>;

/** "PRIVATE" → "private" and the like, for every enum above. */
export function fromDb<T extends string>(map: Record<T, string>, value: string): T {
  const found = (Object.keys(map) as T[]).find((key) => map[key] === value);
  if (!found) throw new Error(`Unknown value ${value}`);
  return found;
}

export const DB_TIMELINE_KIND = {
  proposed: 'PROPOSED',
  confirmed: 'CONFIRMED',
  newTimeProposed: 'NEW_TIME_PROPOSED',
  newTimeAccepted: 'NEW_TIME_ACCEPTED',
  declined: 'DECLINED',
  withdrawn: 'WITHDRAWN',
  cancelled: 'CANCELLED',
  noShow: 'NO_SHOW',
  noShowReversed: 'NO_SHOW_REVERSED',
  lateCancellationCleared: 'LATE_CANCELLATION_CLEARED',
  disputed: 'DISPUTED',
  disputeResolved: 'DISPUTE_RESOLVED',
} as const satisfies Partial<Record<TimelineKind, string>>;

export interface BookingSettings {
  readonly requestExpiryDays: number;
  readonly sessionLengths: readonly number[];
  readonly customLength: { readonly enabled: boolean; readonly min: number; readonly max: number };
  readonly maxPeople: Readonly<Record<Visibility, number>>;
  readonly visibility: Readonly<Record<Visibility, boolean>>;
  readonly lateCancellationHours: number;
  readonly joinOpensMinutes: number;
  readonly noShowAfterMinutes: number;
  readonly practiseNowExpirySeconds: number;
  readonly weeklyBookingLimit: number;
  readonly reliability: {
    readonly windowDays: number;
    readonly flagAfterStrikes: number;
    readonly restrictionDays: number;
  };
}

/** What the webapp sees: everything but the reliability rules and the weekly limit. */
export type PublicBookingSettings = Omit<BookingSettings, 'reliability' | 'weeklyBookingLimit'>;

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  requestExpiryDays: 7,
  sessionLengths: [30, 45, 60, 90],
  customLength: { enabled: true, min: 5, max: 180 },
  maxPeople: { private: 10, group: 50, open: 50 },
  visibility: { private: true, group: true, open: true },
  lateCancellationHours: 2,
  joinOpensMinutes: 10,
  noShowAfterMinutes: 10,
  practiseNowExpirySeconds: 120,
  weeklyBookingLimit: 10,
  reliability: { windowDays: 30, flagAfterStrikes: 3, restrictionDays: 14 },
};

type Range = { readonly min: number; readonly max: number };

export const BOOKING_LIMITS = {
  requestExpiryDays: { min: 1, max: 30 },
  sessionLength: { min: 5, max: 180 },
  sessionLengthCount: { min: 1, max: 6 },
  customLength: { min: 5, max: 240 },
  maxPeople: { min: 2, max: 100 },
  lateCancellationHours: { min: 0, max: 48 },
  joinOpensMinutes: { min: 0, max: 60 },
  noShowAfterMinutes: { min: 1, max: 60 },
  practiseNowExpirySeconds: { min: 30, max: 600 },
  weeklyBookingLimit: { min: 1, max: 100 },
  windowDays: { min: 7, max: 90 },
  flagAfterStrikes: { min: 1, max: 20 },
  restrictionDays: { min: 1, max: 90 },
} as const satisfies Record<string, Range>;

/** Fixed rules that are not admin settings. */
export const SESSION_RULES = {
  /** A no-show can be marked until this long after the end. */
  noShowGraceHours: 24,
  /** A candidate can dispute a no-show for this many days. */
  disputeDays: 7,
  /** History lists at most this many sessions. */
  historyLimit: 100,
  titleMax: 120,
  subjectMax: 120,
  messageMax: 500,
  disputeMessageMax: 1000,
  /** The weekly limit counts sessions proposed in the last 7 days. */
  weeklyWindowDays: 7,
  freeTimesMaxDays: 31,
  freeTimesDefaultDays: 14,
  freeTimesMaxSlots: 20,
  /** Free times start on these minute boundaries. */
  freeTimesStepMinutes: 15,
} as const;

export const SESSIONS_ERROR_CODES = {
  notFound: 'sessions.not_found',
  invalidState: 'sessions.invalid_state',
  notAllowed: 'sessions.not_allowed',
  weeklyLimit: 'sessions.weekly_limit',
  restricted: 'sessions.restricted',
  tooEarly: 'sessions.too_early',
  alreadyDisputed: 'sessions.already_disputed',
  /** The session room isn't open: before Join opens, after the end, or not booked. */
  roomClosed: 'sessions.room_closed',
} as const;
