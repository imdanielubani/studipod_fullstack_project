/**
 * Sessions API (studipod-backend `/v1/sessions`): study sessions between candidates, their
 * requests and new times, cancellations, no-shows and disputes, plus the booking rules set in
 * the admin dashboard. Every time is an ISO 8601 UTC string.
 */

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

/** Derived by the API from now against the start and end of a confirmed session. */
export const SESSION_PHASES = ['upcoming', 'inProgress', 'past'] as const;
export type SessionPhase = (typeof SESSION_PHASES)[number];

export const SESSION_VISIBILITIES = ['private', 'group', 'open'] as const;
export type SessionVisibility = (typeof SESSION_VISIBILITIES)[number];

/** "instant" is Practise now. */
export const SESSION_KINDS = ['booked', 'instant'] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export const CANCEL_REASONS = ['cameUp', 'unwell', 'work', 'other', 'admin'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
/** The reasons a candidate can choose; "admin" is set only by StudiPod. */
export type CandidateCancelReason = Exclude<CancelReason, 'admin'>;

export const PARTICIPANT_ROLES = ['organiser', 'invitee'] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export const PARTICIPANT_RESPONSES = ['pending', 'accepted', 'declined'] as const;
export type ParticipantResponse = (typeof PARTICIPANT_RESPONSES)[number];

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

export const TIMELINE_ACTORS = ['you', 'partner', 'studipod'] as const;
export type TimelineActor = (typeof TIMELINE_ACTORS)[number];

export const DISPUTE_STATUSES = ['open', 'upheld', 'reversed'] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

/** Feedback on a completed session (see src/features/feedback): only `given` has a rating. */
export const SESSION_FEEDBACK_STATUSES = ['open', 'given', 'closed'] as const;
export type SessionFeedbackStatus = (typeof SESSION_FEEDBACK_STATUSES)[number];

export type SessionFeedbackSummary = {
  status: SessionFeedbackStatus;
  /** The session's end plus 7 days. */
  closesAt: string;
  rating: number | null;
};

export type SessionPerson = {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  avatarUrl: string | null;
  profession: string | null;
  city: string | null;
  timeZone: string | null;
  isConnected: boolean;
};

export type SessionParticipant = SessionPerson & {
  role: ParticipantRole;
  response: ParticipantResponse;
  noShowAt: string | null;
};

export type SessionTimelineStep = {
  kind: TimelineKind;
  at: string;
  actor: TimelineActor | null;
};

export type ApiSession = {
  id: string;
  title: string;
  subject: string;
  exam: { id: string; name: string };
  kind: SessionKind;
  visibility: SessionVisibility;
  status: SessionStatus;
  phase: SessionPhase;
  startsAt: string;
  endsAt: string;
  minutes: number;
  createdAt: string;
  organiserId: string;
  /** Everyone except you. */
  participants: SessionParticipant[];
  myRole: ParticipantRole;
  myResponse: ParticipantResponse;
  expiresAt: string | null;
  pendingTime: { startsAt: string; endsAt: string; proposedBy: 'you' | 'partner' } | null;
  cancellation: {
    by: TimelineActor;
    reason: CancelReason;
    isLate: boolean;
    at: string;
  } | null;
  /** The message the canceller wrote; only ever sent to the people in the session. */
  cancellationMessage: string | null;
  joinOpensAt: string;
  canMarkNoShowAt: string;
  /** Only on a no-show marked against you, once you've disputed it. */
  dispute: { status: DisputeStatus } | null;
  timeline: SessionTimelineStep[];
  /**
   * Your feedback on it: null when feedback doesn't apply (not completed, nobody else came).
   * Older API versions leave it out.
   */
  feedback?: SessionFeedbackSummary | null;
};

/** Booking rules from the admin dashboard that the webapp follows. */
export type BookingRules = {
  requestExpiryDays: number;
  sessionLengths: number[];
  customLength: { enabled: boolean; min: number; max: number };
  maxPeople: Record<SessionVisibility, number>;
  visibility: Record<SessionVisibility, boolean>;
  lateCancellationHours: number;
  joinOpensMinutes: number;
  noShowAfterMinutes: number;
  practiseNowExpirySeconds: number;
};

/** The rules used until the API answers (and with the sample sessions). */
export const DEFAULT_BOOKING_RULES: BookingRules = {
  requestExpiryDays: 7,
  sessionLengths: [30, 45, 60, 90],
  customLength: { enabled: true, min: 5, max: 180 },
  maxPeople: { private: 10, group: 50, open: 50 },
  visibility: { private: true, group: true, open: true },
  lateCancellationHours: 2,
  joinOpensMinutes: 10,
  noShowAfterMinutes: 10,
  practiseNowExpirySeconds: 120,
};

/** How many sessions you can still propose this week. `limit` null: unlimited on this plan. */
export type WeeklyAllowance = { used: number; limit: number | null; resetsAt: string };

export type SessionsOverview = {
  /** Confirmed sessions you're in, including those in progress. */
  upcoming: ApiSession[];
  /** Waiting for your answer: proposals, and new times someone else suggested. */
  incoming: ApiSession[];
  /** Waiting for someone else: your proposals and the new times you suggested. */
  sent: ApiSession[];
  /** Newest first, the last 100. */
  history: ApiSession[];
  settings: BookingRules;
  weekly: WeeklyAllowance;
};

export type FreeSlot = { startsAt: string; endsAt: string };

export type FreeTimesQuery = {
  with: readonly string[];
  minutes: number;
  from?: string;
  days?: number;
};

export type NewSessionInput = {
  title: string;
  examId: string;
  subject: string;
  kind: SessionKind;
  visibility: SessionVisibility;
  /** Ignored for instant sessions (they start now). */
  startsAt: string;
  minutes: number;
  inviteeIds: string[];
  message?: string;
};

export type CancelSessionInput = { reason: CandidateCancelReason; message?: string };

export interface SessionsApi {
  overview(): Promise<SessionsOverview>;
  get(id: string): Promise<ApiSession>;
  freeTimes(query: FreeTimesQuery): Promise<FreeSlot[]>;
  create(input: NewSessionInput): Promise<ApiSession>;
  /** Accepts a proposal, or the new time someone suggested. */
  accept(id: string): Promise<ApiSession>;
  /** Declines a proposal, or a suggested new time (the old time stays). */
  decline(id: string): Promise<ApiSession>;
  /** Suggests another time; the old one stays booked until it's accepted. */
  newTime(id: string, startsAt: string): Promise<ApiSession>;
  /** The organiser takes back a proposal nobody has answered. */
  withdraw(id: string): Promise<void>;
  cancel(id: string, input: CancelSessionInput): Promise<ApiSession>;
  markNoShow(id: string, userId: string): Promise<ApiSession>;
  dispute(id: string, message?: string): Promise<ApiSession>;
}

export const SESSIONS_ERROR_CODES = {
  notFound: 'sessions.not_found',
  invalidState: 'sessions.invalid_state',
  notAllowed: 'sessions.not_allowed',
  weeklyLimit: 'sessions.weekly_limit',
  restricted: 'sessions.restricted',
  tooEarly: 'sessions.too_early',
  alreadyDisputed: 'sessions.already_disputed',
  unavailable: 'sessions.unavailable',
} as const;

/** A no-show can be disputed for this many days. */
export const DISPUTE_WINDOW_DAYS = 7;
