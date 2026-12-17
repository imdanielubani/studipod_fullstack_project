import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  BLOCK_SOURCES,
  FACTOR_KEYS,
  MATCH_KINDS,
  RATINGS,
  RELATIONS,
  SORT_OPTIONS,
  type BlockedUser,
  type CandidateCard,
  type CandidateProfile,
  type DiscoverPage,
  type DiscoverQuery,
  type FactorKey,
  type MatchFactor,
  type Partner,
  type PartnerRequests,
  type PartnersApi,
  type PartnersOverview,
  type ReceivedRequest,
  type SentRequest,
} from './contract';

const isFactorKey = (key: string): key is FactorKey =>
  (FACTOR_KEYS as readonly string[]).includes(key);

/** Find partners routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const PARTNERS_ENDPOINTS = {
  overview: '/partners/overview',
  discover: '/partners/discover',
  candidate: (id: string) => `/partners/candidates/${encodeURIComponent(id)}`,
  requests: '/partners/requests',
  request: (id: string) => `/partners/requests/${encodeURIComponent(id)}`,
  accept: (id: string) => `/partners/requests/${encodeURIComponent(id)}/accept`,
  decline: (id: string) => `/partners/requests/${encodeURIComponent(id)}/decline`,
  partners: '/partners',
  partner: (userId: string) => `/partners/${encodeURIComponent(userId)}`,
  blocks: '/partners/blocks',
  block: (userId: string) => `/partners/blocks/${encodeURIComponent(userId)}`,
  reports: '/partners/reports',
} as const;

const isoDate = z.iso.datetime({ offset: true });

/** Enum values arrive lower-case and hyphenated; tolerate "NO_SHOW"-style spellings too. */
function looseEnum<T extends readonly [string, ...string[]]>(values: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' ? value.toLowerCase().replaceAll('_', '-') : value),
    z.enum(values),
  );
}

/**
 * Their exam and how they matched. An older API sends neither: the match is exact and their
 * exam is the viewer's. An unknown kind is read as exact.
 */
const matchFields = {
  matchKind: z.enum(MATCH_KINDS).catch('exact'),
  theirExamId: z.string().optional(),
  theirExamName: z.string().optional(),
  categoryName: z.string().nullable().catch(null),
};

/** Fills their exam from the viewer's when an older API leaves it out. */
function withTheirExam<
  T extends { examId: string; examName: string; theirExamId?: string; theirExamName?: string },
>(card: T): T & { theirExamId: string; theirExamName: string } {
  return {
    ...card,
    theirExamId: card.theirExamId || card.examId,
    theirExamName: card.theirExamName || card.examName,
  };
}

/** Older APIs leave the last seen fields out: status hidden, no time. */
const presenceFields = {
  isOnline: z.boolean().default(false),
  lastSeenAt: isoDate.nullable().catch(null).default(null),
  presenceVisible: z.boolean().default(false),
};

const sharedExamSchema = z.object({ id: z.string(), name: z.string(), primary: z.boolean() });

const cardFields = z.object({
  id: z.string().min(1),
  name: z.string(),
  firstName: z.string(),
  initials: z.string(),
  photoUrl: z.string().nullable(),
  profession: z.string(),
  city: z.string(),
  countryCode: z.string(),
  countryLabel: z.string(),
  gmtOffset: z.number().nullable(),
  localTime: z.string(),
  match: z.number(),
  rating: z.enum(RATINGS),
  ...presenceFields,
  sessions: z.number().int().nonnegative(),
  joinedAt: isoDate,
  examId: z.string(),
  examName: z.string().default(''),
  ...matchFields,
  // Older APIs leave them out: only the matched exam is known.
  sharedExams: z.array(sharedExamSchema).default([]),
  sharedCount: z.number().int().nonnegative().default(0),
  reasons: z.array(z.object({ kind: z.enum(['check', 'time']), text: z.string() })),
  relation: z.enum(RELATIONS),
});

const cardSchema = cardFields.transform(withTheirExam) satisfies z.ZodType<CandidateCard, unknown>;

const personExamSchema = z.object({
  id: z.string(),
  name: z.string(),
  date: z.string().nullable(),
  shared: z.boolean(),
  // Older APIs leave it out: nothing is marked related.
  related: z.boolean().default(false),
});

const profileSchema = cardFields
  .extend({
    specialty: z.string(),
    educationLevel: z.string().nullable(),
    languages: z.array(z.string()),
    memberSince: isoDate,
    exam: z.object({ id: z.string(), name: z.string(), date: z.string().nullable() }),
    // Older APIs leave it out: the profile then shows only `exam`.
    exams: z.array(personExamSchema).default([]),
    about: z.string().nullable(),
    subjects: z.array(z.string()),
    weakAreas: z.array(z.string()),
    // Factors this app doesn't know (such as the retired `profession` from an older API) are dropped.
    factors: z
      .array(z.object({ key: z.string(), score: z.number(), detail: z.string() }))
      .transform((list) => list.filter((factor): factor is MatchFactor => isFactorKey(factor.key))),
    examDays: z.array(z.string()),
    attendance: z.object({ attended: z.number(), booked: z.number() }).nullable(),
    replyTime: z.string().nullable(),
    connectedSince: isoDate.nullable(),
    sessionsTogether: z.number().int().nonnegative(),
    requestId: z.string().nullable(),
    // Older APIs leave it out: only partners can be messaged there.
    canMessage: z.boolean().default(false),
  })
  // An older API: their exam is the one on the profile.
  .transform((profile) =>
    withTheirExam({
      ...profile,
      theirExamId: profile.theirExamId || profile.exam.id,
      theirExamName: profile.theirExamName || profile.exam.name,
    }),
  ) satisfies z.ZodType<CandidateProfile, unknown>;

const requestPersonSchema = cardFields.pick({
  id: true,
  name: true,
  firstName: true,
  initials: true,
  photoUrl: true,
  profession: true,
  city: true,
  gmtOffset: true,
  match: true,
  isOnline: true,
  lastSeenAt: true,
  presenceVisible: true,
});

export const sentRequestSchema = z.object({
  id: z.string().min(1),
  createdAt: isoDate,
  expiresAt: isoDate,
  candidate: requestPersonSchema,
}) satisfies z.ZodType<SentRequest>;

const receivedRequestSchema = sentRequestSchema.extend({
  note: z.string().nullable(),
}) satisfies z.ZodType<ReceivedRequest>;

export const partnerSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  firstName: z.string(),
  initials: z.string(),
  photoUrl: z.string().nullable(),
  profession: z.string(),
  city: z.string(),
  examName: z.string().nullable(),
  exams: z.array(personExamSchema).default([]),
  since: isoDate,
  sessions: z.number().int().nonnegative(),
  ...presenceFields,
}) satisfies z.ZodType<Partner, unknown>;

const codeOption = z.object({ code: z.string(), label: z.string() });
const facetOption = codeOption.extend({ count: z.number().int().nonnegative() });

export const overviewSchema = z.object({
  emailVerified: z.boolean(),
  homeCountry: z.string(),
  // Older APIs leave it out: then every filter is offered.
  viewer: z
    .object({ hasTimezone: z.boolean(), hasSchedule: z.boolean() })
    .default({ hasTimezone: true, hasSchedule: true }),
  myExams: z.array(z.object({ id: z.string(), name: z.string() })),
  options: z.object({
    languages: z.array(codeOption),
    countries: z.array(codeOption),
  }),
  rules: z.object({
    pageSize: z.number().int().positive(),
    sortOptions: z.array(z.enum(SORT_OPTIONS)),
    nearTimezoneHours: z.number().int().positive(),
    noteMaxLength: z.number().int().positive(),
    requestExpiryDays: z.number().int().positive(),
  }),
  allowance: z.object({
    limit: z.number().int().nonnegative(),
    used: z.number().int().nonnegative(),
    resetsAt: isoDate,
  }),
  counts: z.object({
    partners: z.number().int().nonnegative(),
    received: z.number().int().nonnegative(),
  }),
}) satisfies z.ZodType<PartnersOverview, unknown>;

const discoverSchema = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(cardSchema),
  facets: z
    .object({ languages: z.array(facetOption), countries: z.array(facetOption) })
    .nullable()
    .default(null),
}) satisfies z.ZodType<DiscoverPage, unknown>;

const requestsSchema = z.object({
  received: z.array(receivedRequestSchema),
  sent: z.array(sentRequestSchema),
}) satisfies z.ZodType<PartnerRequests>;

const blockSchema = z.object({
  userId: z.string().min(1),
  name: z.string(),
  initials: z.string(),
  photoUrl: z.string().nullable(),
  blockedAt: isoDate,
  source: looseEnum(BLOCK_SOURCES),
}) satisfies z.ZodType<BlockedUser, unknown>;

/**
 * Only the filters in use go into the URL; lists are comma-separated. "All my exams" leaves
 * `examId` out. "My country" is sent as `country` (never `onlyMyCountry` as well, so the two
 * can't clash). `recommended` is sent only by Home's Recommended partners.
 */
export function discoverSearch(query: DiscoverQuery): string {
  const params = new URLSearchParams({
    ...(query.examId === null ? {} : { examId: query.examId }),
    matchSchedule: String(query.matchSchedule),
    timezone: query.timezone,
    sort: query.sort,
    offset: String(query.offset),
    limit: String(query.limit),
  });
  if (query.language) params.set('language', query.language);
  if (query.country) params.set('country', query.country);
  const search = query.q.trim();
  if (search) params.set('q', search);
  if (query.recommended) params.set('recommended', 'true');
  return params.toString();
}

export function createHttpPartnersApi(baseUrl: string): PartnersApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    overview: () => call(PARTNERS_ENDPOINTS.overview, overviewSchema),
    discover: (query) =>
      call(`${PARTNERS_ENDPOINTS.discover}?${discoverSearch(query)}`, discoverSchema),
    profile: (id) => call(PARTNERS_ENDPOINTS.candidate(id), profileSchema),
    sendRequest: (input) =>
      call(PARTNERS_ENDPOINTS.requests, sentRequestSchema, { method: 'POST', body: input }),
    listRequests: () => call(PARTNERS_ENDPOINTS.requests, requestsSchema),
    acceptRequest: (id) => call(PARTNERS_ENDPOINTS.accept(id), partnerSchema, { method: 'POST' }),
    declineRequest: (id) => call(PARTNERS_ENDPOINTS.decline(id), null, { method: 'POST' }),
    withdrawRequest: (id) => call(PARTNERS_ENDPOINTS.request(id), null, { method: 'DELETE' }),
    listPartners: async () =>
      (await call(PARTNERS_ENDPOINTS.partners, z.object({ items: z.array(partnerSchema) }))).items,
    removePartner: (userId) => call(PARTNERS_ENDPOINTS.partner(userId), null, { method: 'DELETE' }),
    listBlocks: async () =>
      (await call(PARTNERS_ENDPOINTS.blocks, z.object({ items: z.array(blockSchema) }))).items,
    block: (userId, source) =>
      call(PARTNERS_ENDPOINTS.blocks, null, { method: 'POST', body: { userId, source } }),
    unblock: (userId) => call(PARTNERS_ENDPOINTS.block(userId), null, { method: 'DELETE' }),
    report: (input) => call(PARTNERS_ENDPOINTS.reports, null, { method: 'POST', body: input }),
  };
}
