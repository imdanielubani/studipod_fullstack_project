import { z } from 'zod';

import type { UserRow } from '@/features/user-management/api/contract';

/**
 * Matching › Configuration and Activity, and the Matching tab on a user's profile.
 * Implemented in studipod-backend under /api/v1/admin/matching and
 * /api/v1/admin/users/:id/matching. Reading needs matching.view; saving the
 * rules needs matching.manage too. Request notes are private and never sent here.
 */
const enc = encodeURIComponent;

export const FACTOR_KEYS = ['exam', 'availability', 'subjects', 'weakAreas', 'timezone'] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export const SORT_OPTIONS = ['best', 'online', 'sessions', 'newest'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const RATINGS = ['excellent', 'veryGood', 'good', 'fair'] as const;
export type Rating = (typeof RATINGS)[number];

export const REQUEST_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'withdrawn',
  'expired',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const VISIBILITIES = ['same-exam', 'everyone', 'invite-only'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const PERIODS = ['today', '7d', '30d', '90d', 'custom'] as const;
export type Period = (typeof PERIODS)[number];

/** A period; custom ranges also carry their first and last day (YYYY-MM-DD, UTC). */
export type ActivityQuery = { period: Period; from?: string; to?: string };

function activityParams(query: ActivityQuery): string {
  const params = new URLSearchParams({ period: query.period });
  if (query.period === 'custom' && query.from && query.to) {
    params.set('from', query.from);
    params.set('to', query.to);
  }
  return params.toString();
}

export const FUNNEL_KEYS = ['discover', 'profile', 'request', 'accepted'] as const;

/** Limits the backend applies; the form checks the same ones. */
export const MATCHING_LIMITS = {
  weight: { min: 0, max: 100 },
  rating: { min: 1, max: 99 },
  minimumScore: { min: 0, max: 99 },
  nearTimezoneHours: { min: 1, max: 6 },
  pageSize: { min: 6, max: 24 },
  onlineWindowMinutes: { min: 1, max: 60 },
  requestExpiryDays: { min: 1, max: 30 },
  noteMaxLength: { min: 50, max: 1000 },
  weeklyRequestLimit: { min: 1, max: 100 },
  reaskCooldownDays: { min: 0, max: 90 },
} as const;
export type LimitedField = keyof typeof MATCHING_LIMITS;

export type RequestLogQuery = {
  status: RequestStatus | null;
  examId: string | null;
  search: string;
  page: number;
};

export const REQUESTS_PAGE_SIZE = 10;

function requestParams(query: Omit<RequestLogQuery, 'page'>, page?: number): string {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.examId) params.set('examId', query.examId);
  const term = query.search.trim();
  if (term) params.set('q', term);
  if (page !== undefined) {
    params.set('page', String(page));
    params.set('pageSize', String(REQUESTS_PAGE_SIZE));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const MATCHING_ENDPOINTS = {
  settings: 'admin/matching/settings',
  check: 'admin/matching/check',
  activity: (query: ActivityQuery) => `admin/matching/activity?${activityParams(query)}`,
  requests: (query: RequestLogQuery) =>
    `admin/matching/requests${requestParams(query, query.page)}`,
  exportRequests: (query: Omit<RequestLogQuery, 'page'>) =>
    `admin/matching/requests/export${requestParams(query)}`,
  userMatching: (id: string) => `admin/users/${enc(id)}/matching`,
  searchUsers: (term: string) => `admin/users?search=${enc(term.trim())}`,
} as const;

/** Error codes the matching screens branch on. */
export const MATCHING_ERROR_CODES = {
  validation: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
} as const;

/** The backend may send enum values in either case ("PENDING" or "pending"). */
const lower = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.toLowerCase() : value),
    z.enum(values),
  );

const iso = z.string();
const int = z.number().int();

/**
 * Profession is no longer a factor: matching is by exam. Unknown keys (such as a
 * `profession` weight from an older backend) are dropped, never sent back.
 */
const weightsSchema = z.object({
  exam: int,
  availability: int,
  subjects: int,
  weakAreas: int,
  timezone: int,
});

const factorSchema = z.object({
  key: z.enum(FACTOR_KEYS),
  weight: z.number(),
  score: z.number(),
  contribution: z.number(),
  detail: z.string(),
});

/** Factors this dashboard doesn't know (such as an old `profession` line) are left out. */
const factorsSchema = z.preprocess(
  (value) =>
    Array.isArray(value)
      ? value.filter(
          (factor: unknown) =>
            typeof factor === 'object' &&
            factor !== null &&
            (FACTOR_KEYS as readonly unknown[]).includes((factor as { key?: unknown }).key),
        )
      : value,
  z.array(factorSchema),
);

export const settingsSchema = z.object({
  weights: weightsSchema,
  ratings: z.object({ excellent: int, veryGood: int, good: int }),
  minimumScore: int,
  nearTimezoneHours: int,
  sortOptions: z.array(z.enum(SORT_OPTIONS)),
  pageSize: int,
  onlineWindowMinutes: int,
  requestExpiryDays: int,
  noteMaxLength: int,
  weeklyRequestLimit: int,
  limitResetDay: lower(WEEKDAYS),
  reaskCooldownDays: int,
});
export type MatchingSettings = z.infer<typeof settingsSchema>;

export const settingsResponseSchema = z.object({
  settings: settingsSchema,
  defaults: settingsSchema,
  updatedAt: iso.nullable(),
  updatedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;

const examSchema = z.object({ id: z.string(), name: z.string() });

/** An exam on a person in the Match checker, with its Exam directory category (if any). */
const categorisedExamSchema = examSchema.extend({ category: z.string().nullable().default(null) });
export type CategorisedExam = z.infer<typeof categorisedExamSchema>;

const checkPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  status: z.string(),
  exams: z.array(categorisedExamSchema),
  visibility: lower(VISIBILITIES).nullable(),
  onboardingFinished: z.boolean(),
});
export type CheckPerson = z.infer<typeof checkPersonSchema>;

const verdictSchema = z.object({ visible: z.boolean(), reasons: z.array(z.string()) });

/**
 * How two candidates match on exams: the same exam ("exact"), exams in the same
 * Exam directory category ("category"), or neither (null).
 */
export const MATCH_KINDS = ['exact', 'category'] as const;
export type MatchKind = (typeof MATCH_KINDS)[number];

/** Whose primary exam (their onboarding exam, first in their list) a shared exam is. */
export const PRIMARY_FOR = ['first', 'second'] as const;
export type PrimaryFor = (typeof PRIMARY_FOR)[number];

/** An exam both prepare for. An older API sends no `primaryFor`: read as nobody's. */
const sharedExamSchema = examSchema.extend({
  primaryFor: z.array(z.enum(PRIMARY_FOR)).default([]),
});
export type SharedExam = z.infer<typeof sharedExamSchema>;

const relatedExamSchema = z.object({
  first: examSchema,
  second: examSchema,
  category: z.string(),
});
export type RelatedExamPair = z.infer<typeof relatedExamSchema>;

/**
 * `examId` is the first person's exam in the best pairing and `secondExamId` the
 * second person's. An older API that only sends shared exams still reads: a shared
 * exam means an exact match on that same exam, and `sharedCount` is the list's length.
 */
export const checkResultSchema = z
  .object({
    first: checkPersonSchema,
    second: checkPersonSchema,
    sharedExams: z.array(sharedExamSchema),
    sharedCount: z.number().int().nonnegative().optional(),
    examId: z.string().nullable(),
    secondExamId: z.string().nullable().optional(),
    matchKind: lower(MATCH_KINDS).nullable().optional(),
    relatedExams: z.array(relatedExamSchema).default([]),
    percent: z.number(),
    rating: z.enum(RATINGS),
    factors: factorsSchema,
    firstSeesSecond: verdictSchema,
    secondSeesFirst: verdictSchema,
  })
  .transform(({ matchKind, secondExamId, sharedCount, ...result }) => {
    const kind: MatchKind | null =
      matchKind !== undefined ? matchKind : result.sharedExams.length > 0 ? 'exact' : null;
    return {
      ...result,
      sharedCount: sharedCount ?? result.sharedExams.length,
      matchKind: kind,
      secondExamId:
        secondExamId !== undefined ? secondExamId : kind === 'exact' ? result.examId : null,
    };
  });
export type CheckResult = z.infer<typeof checkResultSchema>;

export type CheckInput = {
  firstUserId: string;
  secondUserId: string;
  settings?: MatchingSettings;
};

export const activitySchema = z.object({
  period: z.enum(PERIODS),
  from: iso,
  to: iso,
  /** What each `daily` entry covers: an hour (ISO time) for one day, else a day. */
  bucket: z.enum(['hour', 'day']),
  totals: z.object({
    sent: z.number(),
    accepted: z.number(),
    declined: z.number(),
    expired: z.number(),
    withdrawn: z.number(),
    pending: z.number(),
    acceptanceRate: z.number(),
    medianReplyHours: z.number().nullable(),
    newConnections: z.number(),
    removedConnections: z.number(),
    limitReached: z.number(),
    blocks: z.number(),
    reports: z.number(),
  }),
  funnel: z.array(z.object({ key: z.enum(FUNNEL_KEYS), label: z.string(), users: z.number() })),
  daily: z.array(z.object({ date: z.string(), sent: z.number(), accepted: z.number() })),
  scoreBands: z.array(
    z.object({ band: z.enum(RATINGS), sent: z.number(), accepted: z.number(), rate: z.number() }),
  ),
  exams: z.array(
    z.object({
      examId: z.string(),
      name: z.string(),
      candidates: z.number(),
      withoutMatches: z.number(),
    }),
  ),
});
export type MatchingActivity = z.infer<typeof activitySchema>;

const personRefSchema = z.object({ id: z.string(), name: z.string() });

export const requestLogRowSchema = z.object({
  id: z.string(),
  sender: personRefSchema,
  recipient: personRefSchema,
  examId: z.string(),
  examName: z.string(),
  matchPercent: z.number(),
  status: lower(REQUEST_STATUSES),
  createdAt: iso,
  respondedAt: iso.nullable(),
  expiresAt: iso,
  hasNote: z.boolean(),
});
export type RequestLogRow = z.infer<typeof requestLogRowSchema>;

export const requestLogSchema = z.object({
  items: z.array(requestLogRowSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
export type RequestLog = z.infer<typeof requestLogSchema>;

export const userMatchingSchema = z.object({
  visibility: z
    .object({
      visibility: lower(VISIBILITIES),
      showProfession: z.boolean(),
      showEducationLevel: z.boolean(),
      showExamDate: z.boolean(),
    })
    .nullable(),
  exams: z.array(examSchema),
  allowance: z.object({ used: z.number(), limit: z.number(), resetsAt: iso }),
  partners: z.array(z.object({ id: z.string(), name: z.string(), since: iso })),
  requests: z.array(
    z.object({
      id: z.string(),
      direction: z.enum(['sent', 'received']),
      otherUser: personRefSchema,
      status: lower(REQUEST_STATUSES),
      matchPercent: z.number(),
      createdAt: iso,
    }),
  ),
  blocks: z.object({ made: z.number(), received: z.number() }),
  reports: z.object({ made: z.number(), received: z.number() }),
});
export type UserMatching = z.infer<typeof userMatchingSchema>;

/** A candidate to pick in the Match checker (from the users list). */
export type CandidateOption = Pick<
  UserRow,
  'id' | 'name' | 'initials' | 'photoUrl' | 'maskedEmail'
> & {
  profession: string | null;
  country: string | null;
};

export interface MatchingApi {
  getSettings(): Promise<SettingsResponse>;
  saveSettings(settings: MatchingSettings): Promise<SettingsResponse>;
  check(input: CheckInput): Promise<CheckResult>;
  getActivity(query: ActivityQuery): Promise<MatchingActivity>;
  listRequests(query: RequestLogQuery): Promise<RequestLog>;
  /** The requests log as CSV text (same filters, at most 5,000 rows). */
  exportRequests(query: Omit<RequestLogQuery, 'page'>): Promise<string>;
  getUserMatching(id: string): Promise<UserMatching>;
  searchCandidates(term: string): Promise<CandidateOption[]>;
}
