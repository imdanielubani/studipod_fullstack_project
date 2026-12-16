import { z } from 'zod';

import type { ActivityQuery, Period } from '@/features/matching-management/api/contract';

/**
 * Bookings › Sessions, Problems and Booking settings, and the Sessions tab on a user's
 * profile. Implemented in studipod-backend under /api/v1/admin/bookings and
 * /api/v1/admin/users/:id/sessions. Reading needs bookings.view; every change needs
 * bookings.manage too. A candidate's cancellation message is private and never sent here.
 * Session feedback (ratings, tags and a private comment) is read only.
 */
const enc = encodeURIComponent;

export type { ActivityQuery, Period };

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

export const CANCEL_REASONS = ['cameUp', 'unwell', 'work', 'other', 'admin'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export const PARTICIPANT_ROLES = ['organiser', 'invitee'] as const;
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

export const SESSION_TABS = ['upcoming', 'requests', 'inProgress', 'history'] as const;
export type SessionTab = (typeof SESSION_TABS)[number];

export const DISPUTE_STATUSES = ['open', 'upheld', 'reversed'] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];
export type DisputeOutcome = Exclude<DisputeStatus, 'open'>;

/** What a partner can say about a session: the first six went well, the last four could be better. */
export const FEEDBACK_TAGS = [
  'wellPrepared',
  'clearExplanations',
  'goodQuestions',
  'encouraging',
  'focused',
  'onTime',
  'startedLate',
  'offTopic',
  'unprepared',
  'connectionProblems',
] as const;
export type FeedbackTag = (typeof FEEDBACK_TAGS)[number];
const isFeedbackTag = (value: string): value is FeedbackTag =>
  (FEEDBACK_TAGS as ReadonlyArray<string>).includes(value);
export const POSITIVE_FEEDBACK_TAGS: ReadonlyArray<FeedbackTag> = FEEDBACK_TAGS.slice(0, 6);

export const SESSIONS_PAGE_SIZE = 20;
export const PROBLEMS_PAGE_SIZE = 20;
/** Longest restriction an administrator can set, in days (the backend applies the same). */
export const MAX_RESTRICTION_DAYS = 90;

/** Filters on the sessions list; null means "any". */
export type SessionFilters = {
  status: SessionStatus | null;
  visibility: Visibility | null;
  kind: SessionKind | null;
  examId: string | null;
  subject: string | null;
  minutes: number | null;
  /** First and last day, YYYY-MM-DD (UTC). */
  from: string | null;
  to: string | null;
};

export const NO_SESSION_FILTERS: SessionFilters = {
  status: null,
  visibility: null,
  kind: null,
  examId: null,
  subject: null,
  minutes: null,
  from: null,
  to: null,
};

export type SessionListQuery = {
  tab: SessionTab;
  filters: SessionFilters;
  search: string;
  page: number;
};

export type DisputeQuery = { status: 'open' | 'resolved'; page: number };

function sessionParams(query: SessionListQuery): string {
  const params = new URLSearchParams({ tab: query.tab });
  for (const [key, value] of Object.entries(query.filters)) {
    if (value !== null && value !== '') params.set(key, String(value));
  }
  const term = query.search.trim();
  if (term) params.set('q', term);
  params.set('page', String(query.page));
  params.set('pageSize', String(SESSIONS_PAGE_SIZE));
  return params.toString();
}

function rangeParams(query: ActivityQuery): string {
  const params = new URLSearchParams({ period: query.period });
  if (query.period === 'custom' && query.from && query.to) {
    params.set('from', query.from);
    params.set('to', query.to);
  }
  return params.toString();
}

export const BOOKINGS_ENDPOINTS = {
  summary: (query: ActivityQuery) => `admin/bookings/summary?${rangeParams(query)}`,
  sessions: (query: SessionListQuery) => `admin/bookings/sessions?${sessionParams(query)}`,
  session: (id: string) => `admin/bookings/sessions/${enc(id)}`,
  cancel: (id: string) => `admin/bookings/sessions/${enc(id)}/cancel`,
  reverseNoShow: (id: string, userId: string) =>
    `admin/bookings/sessions/${enc(id)}/participants/${enc(userId)}/reverse-no-show`,
  clearLateCancellation: (id: string, userId: string) =>
    `admin/bookings/sessions/${enc(id)}/participants/${enc(userId)}/clear-late-cancellation`,
  disputes: (query: DisputeQuery) =>
    `admin/bookings/problems/disputes?${new URLSearchParams({
      status: query.status,
      page: String(query.page),
      pageSize: String(PROBLEMS_PAGE_SIZE),
    }).toString()}`,
  resolveDispute: (id: string) => `admin/bookings/problems/disputes/${enc(id)}/resolve`,
  reliability: (page: number) =>
    `admin/bookings/problems/reliability?page=${page}&pageSize=${PROBLEMS_PAGE_SIZE}`,
  restrictions: 'admin/bookings/restrictions',
  restriction: (userId: string) => `admin/bookings/restrictions/${enc(userId)}`,
  settings: 'admin/bookings/settings',
  userSessions: (id: string) => `admin/users/${enc(id)}/sessions`,
} as const;

/** Error codes the booking screens branch on. */
export const BOOKINGS_ERROR_CODES = {
  validation: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
} as const;

const iso = z.string();
const int = z.number().int();

export const adminPersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable().default(null),
});
export type AdminPerson = z.infer<typeof adminPersonSchema>;

const adminRefSchema = z.object({ id: z.string(), fullName: z.string() });
export type AdminRef = z.infer<typeof adminRefSchema>;

const examSchema = z.object({ id: z.string(), name: z.string() });

const participantSchema = adminPersonSchema.extend({
  role: z.enum(PARTICIPANT_ROLES),
  response: z.enum(PARTICIPANT_RESPONSES),
  noShowAt: iso.nullable(),
  noShowMarkedBy: adminPersonSchema.nullable(),
  noShowReversedAt: iso.nullable(),
});
export type SessionParticipant = z.infer<typeof participantSchema>;

const cancellationSchema = z.object({
  by: adminPersonSchema.nullable(),
  byAdmin: adminRefSchema.nullable(),
  reason: z.enum(CANCEL_REASONS),
  isLate: z.boolean(),
  at: iso,
  lateCleared: z.boolean(),
});

export const sessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  subject: z.string(),
  exam: examSchema,
  kind: z.enum(SESSION_KINDS),
  visibility: z.enum(VISIBILITIES),
  status: z.enum(SESSION_STATUSES),
  phase: z.enum(SESSION_PHASES),
  startsAt: iso,
  endsAt: iso,
  minutes: int,
  createdAt: iso,
  expiresAt: iso.nullable(),
  organiser: adminPersonSchema,
  participants: z.array(participantSchema),
  pendingTime: z.object({ startsAt: iso, endsAt: iso, proposedBy: adminPersonSchema }).nullable(),
  cancellation: cancellationSchema.nullable(),
});
export type AdminSession = z.infer<typeof sessionSchema>;

export const disputeSchema = z.object({
  id: z.string(),
  session: z.object({ id: z.string(), title: z.string(), startsAt: iso }),
  candidate: adminPersonSchema,
  markedBy: adminPersonSchema.nullable(),
  createdAt: iso,
  status: z.enum(DISPUTE_STATUSES),
  /** What the candidate wrote to StudiPod when they disputed (may be empty). */
  message: z.string().nullable().default(null),
  resolvedAt: iso.nullable(),
  resolvedBy: adminRefSchema.nullable(),
  /** The administrator's note when they resolved it. */
  note: z.string().nullable(),
});
export type AdminDispute = z.infer<typeof disputeSchema>;

/**
 * One person's feedback on a session they took part in. The comment is private to
 * StudiPod: partners never see it; administrators with bookings.view do.
 */
export const sessionFeedbackSchema = z.object({
  id: z.string(),
  author: adminPersonSchema,
  rating: int.min(1).max(5),
  /** Tags this console doesn't know yet are left out rather than failing the page. */
  tags: z
    .array(z.string())
    .default([])
    .transform((tags) => tags.filter(isFeedbackTag)),
  comment: z.string().nullable().default(null),
  studyAgain: z.boolean().nullable().default(null),
  reported: z.boolean().default(false),
  createdAt: iso,
  updatedAt: iso,
});
export type SessionFeedback = z.infer<typeof sessionFeedbackSchema>;

export const sessionDetailSchema = sessionSchema.extend({
  timeline: z.array(
    z.object({
      kind: z.enum(TIMELINE_KINDS),
      at: iso,
      actor: z.object({
        type: z.enum(['candidate', 'admin', 'system']),
        id: z.string().nullable(),
        fullName: z.string().nullable(),
      }),
      note: z.string().nullable(),
    }),
  ),
  reschedules: z.array(
    z.object({
      fromStartsAt: iso,
      toStartsAt: iso,
      proposedBy: adminPersonSchema,
      at: iso,
      outcome: z.enum(['accepted', 'declined', 'pending']),
    }),
  ),
  dispute: disputeSchema.nullable(),
  /** Older responses have no feedback field. */
  feedback: z.array(sessionFeedbackSchema).default([]),
});
export type AdminSessionDetail = z.infer<typeof sessionDetailSchema>;
export type TimelineEntry = AdminSessionDetail['timeline'][number];

const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), page: int, pageSize: int, total: int });

export const sessionPageSchema = pageOf(sessionSchema);
export type SessionPage = z.infer<typeof sessionPageSchema>;

export const summarySchema = z.object({
  range: z.object({ from: iso, to: iso, bucket: z.enum(['hour', 'day']) }),
  totals: z.object({
    scheduledToday: int,
    inProgress: int,
    completed: int,
    cancelled: int,
    noShows: int,
    lateCancellations: int,
    /** Shares from 0 to 1. */
    cancelRate: z.number(),
    noShowRate: z.number(),
  }),
  series: z.array(z.object({ at: iso, completed: int, cancelled: int, noShows: int })),
});
export type BookingSummary = z.infer<typeof summarySchema>;

export const disputePageSchema = pageOf(disputeSchema).extend({ openCount: int });
export type DisputePage = z.infer<typeof disputePageSchema>;

const restrictionSchema = z.object({ until: iso, note: z.string(), by: adminRefSchema });
export type Restriction = z.infer<typeof restrictionSchema>;

export const reliabilityRowSchema = z.object({
  candidate: adminPersonSchema,
  strikes: int,
  lateCancellations: int,
  noShows: int,
  lastStrikeAt: iso.nullable(),
  restriction: restrictionSchema.nullable(),
});
export type ReliabilityRow = z.infer<typeof reliabilityRowSchema>;

export const reliabilityPageSchema = pageOf(reliabilityRowSchema);
export type ReliabilityPage = z.infer<typeof reliabilityPageSchema>;

export const settingsSchema = z.object({
  requestExpiryDays: int,
  sessionLengths: z.array(int),
  customLength: z.object({ enabled: z.boolean(), min: int, max: int }),
  maxPeople: z.object({ private: int, group: int, open: int }),
  visibility: z.object({ private: z.boolean(), group: z.boolean(), open: z.boolean() }),
  lateCancellationHours: int,
  joinOpensMinutes: int,
  noShowAfterMinutes: int,
  practiseNowExpirySeconds: int,
  weeklyBookingLimit: int,
  reliability: z.object({ windowDays: int, flagAfterStrikes: int, restrictionDays: int }),
});
export type BookingSettings = z.infer<typeof settingsSchema>;

/** Who last saved the rules; older responses may say `name` instead of `fullName`. */
const editorSchema = z.preprocess(
  (value) =>
    value && typeof value === 'object' && !('fullName' in value) && 'name' in value
      ? { ...value, fullName: (value as { name: unknown }).name }
      : value,
  adminRefSchema,
);

export const settingsResponseSchema = z.object({
  settings: settingsSchema,
  defaults: settingsSchema,
  updatedAt: iso.nullable(),
  updatedBy: editorSchema.nullable(),
});
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

export const userSessionsSchema = z.object({
  totals: z.object({
    completed: int,
    cancelled: int,
    noShows: int,
    lateCancellations: int,
    strikes: int,
    minutesPractised: int,
    /** Ratings partners gave sessions they took part in (older responses leave these out). */
    feedbackReceived: int.default(0),
    /** Average of those ratings, one decimal; null when there are none. */
    averageRating: z.number().nullable().default(null),
    feedbackGiven: int.default(0),
  }),
  restriction: restrictionSchema.nullable(),
  recent: z.array(sessionSchema),
});
export type UserSessions = z.infer<typeof userSessionsSchema>;

export type RestrictInput = { userId: string; days: number; note: string };
export type ResolveInput = { outcome: DisputeOutcome; note: string };

export interface BookingsApi {
  getSummary(query: ActivityQuery): Promise<BookingSummary>;
  listSessions(query: SessionListQuery): Promise<SessionPage>;
  getSession(id: string): Promise<AdminSessionDetail>;
  cancelSession(id: string, note: string): Promise<AdminSessionDetail>;
  reverseNoShow(id: string, userId: string, note: string): Promise<AdminSessionDetail>;
  clearLateCancellation(id: string, userId: string, note: string): Promise<AdminSessionDetail>;
  listDisputes(query: DisputeQuery): Promise<DisputePage>;
  resolveDispute(id: string, input: ResolveInput): Promise<AdminDispute>;
  listReliability(page: number): Promise<ReliabilityPage>;
  restrict(input: RestrictInput): Promise<void>;
  liftRestriction(userId: string): Promise<void>;
  getSettings(): Promise<SettingsResponse>;
  saveSettings(settings: BookingSettings): Promise<SettingsResponse>;
  getUserSessions(id: string): Promise<UserSessions>;
}
