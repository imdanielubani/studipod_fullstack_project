import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  CANCEL_REASONS,
  DISPUTE_STATUSES,
  PARTICIPANT_RESPONSES,
  PARTICIPANT_ROLES,
  SESSION_FEEDBACK_STATUSES,
  SESSION_KINDS,
  SESSION_PHASES,
  SESSION_STATUSES,
  SESSION_VISIBILITIES,
  TIMELINE_ACTORS,
  TIMELINE_KINDS,
  type ApiSession,
  type BookingRules,
  type FreeSlot,
  type FreeTimesQuery,
  type SessionsApi,
  type SessionsOverview,
} from './contract';

/** Sessions routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const SESSIONS_ENDPOINTS = {
  list: '/sessions',
  freeTimes: '/sessions/free-times',
  session: (id: string) => `/sessions/${encodeURIComponent(id)}`,
  accept: (id: string) => `/sessions/${encodeURIComponent(id)}/accept`,
  decline: (id: string) => `/sessions/${encodeURIComponent(id)}/decline`,
  newTime: (id: string) => `/sessions/${encodeURIComponent(id)}/new-time`,
  request: (id: string) => `/sessions/${encodeURIComponent(id)}/request`,
  cancel: (id: string) => `/sessions/${encodeURIComponent(id)}/cancel`,
  noShow: (id: string) => `/sessions/${encodeURIComponent(id)}/no-show`,
  dispute: (id: string) => `/sessions/${encodeURIComponent(id)}/dispute`,
} as const;

const isoDate = z.iso.datetime({ offset: true });

const personSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  firstName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
  profession: z.string().nullable(),
  city: z.string().nullable(),
  timeZone: z.string().nullable(),
  isConnected: z.boolean(),
});

const participantSchema = personSchema.extend({
  role: z.enum(PARTICIPANT_ROLES),
  response: z.enum(PARTICIPANT_RESPONSES),
  noShowAt: isoDate.nullable(),
});

export const sessionSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  subject: z.string(),
  exam: z.object({ id: z.string(), name: z.string() }),
  kind: z.enum(SESSION_KINDS),
  visibility: z.enum(SESSION_VISIBILITIES),
  status: z.enum(SESSION_STATUSES),
  phase: z.enum(SESSION_PHASES),
  startsAt: isoDate,
  endsAt: isoDate,
  minutes: z.number().int().positive(),
  createdAt: isoDate,
  organiserId: z.string(),
  participants: z.array(participantSchema),
  myRole: z.enum(PARTICIPANT_ROLES),
  myResponse: z.enum(PARTICIPANT_RESPONSES),
  expiresAt: isoDate.nullable(),
  pendingTime: z
    .object({ startsAt: isoDate, endsAt: isoDate, proposedBy: z.enum(['you', 'partner']) })
    .nullable(),
  cancellation: z
    .object({
      by: z.enum(TIMELINE_ACTORS),
      reason: z.enum(CANCEL_REASONS),
      isLate: z.boolean(),
      at: isoDate,
    })
    .nullable(),
  cancellationMessage: z.string().nullable(),
  joinOpensAt: isoDate,
  canMarkNoShowAt: isoDate,
  dispute: z.object({ status: z.enum(DISPUTE_STATUSES) }).nullable(),
  timeline: z.array(
    z.object({
      kind: z.enum(TIMELINE_KINDS),
      at: isoDate,
      actor: z.enum(TIMELINE_ACTORS).nullable(),
    }),
  ),
  feedback: z
    .object({
      status: z.enum(SESSION_FEEDBACK_STATUSES),
      closesAt: isoDate,
      rating: z.number().int().min(1).max(5).nullable(),
    })
    .nullable()
    .optional(),
}) satisfies z.ZodType<ApiSession>;

const visibilityRecord = <T extends z.ZodType>(value: T) =>
  z.object({ private: value, group: value, open: value });

export const bookingRulesSchema = z.object({
  requestExpiryDays: z.number().int().positive(),
  sessionLengths: z.array(z.number().int().positive()).min(1),
  customLength: z.object({
    enabled: z.boolean(),
    min: z.number().int().positive(),
    max: z.number().int().positive(),
  }),
  maxPeople: visibilityRecord(z.number().int().min(2)),
  visibility: visibilityRecord(z.boolean()),
  lateCancellationHours: z.number().nonnegative(),
  joinOpensMinutes: z.number().int().nonnegative(),
  noShowAfterMinutes: z.number().int().positive(),
  practiseNowExpirySeconds: z.number().int().positive(),
}) satisfies z.ZodType<BookingRules>;

export const overviewSchema = z.object({
  upcoming: z.array(sessionSchema),
  incoming: z.array(sessionSchema),
  sent: z.array(sessionSchema),
  history: z.array(sessionSchema),
  // Unknown extra rules (reliability, the weekly limit) are ignored.
  settings: bookingRulesSchema,
  weekly: z.object({
    used: z.number().int().nonnegative(),
    limit: z.number().int().nonnegative().nullable(),
    resetsAt: isoDate,
  }),
}) satisfies z.ZodType<SessionsOverview>;

const freeTimesSchema = z.object({
  slots: z.array(z.object({ startsAt: isoDate, endsAt: isoDate })),
});

/** `?with=a,b&minutes=60` plus the optional window. */
export function freeTimesSearch(query: FreeTimesQuery): string {
  const params = new URLSearchParams({
    with: query.with.join(','),
    minutes: String(query.minutes),
  });
  if (query.from) params.set('from', query.from);
  if (query.days) params.set('days', String(query.days));
  return params.toString();
}

export function createHttpSessionsApi(baseUrl: string): SessionsApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );
  const post = (path: string, body?: unknown) =>
    call(path, sessionSchema, { method: 'POST', ...(body === undefined ? {} : { body }) });

  return {
    overview: () => call(SESSIONS_ENDPOINTS.list, overviewSchema),
    get: (id) => call(SESSIONS_ENDPOINTS.session(id), sessionSchema),
    freeTimes: async (query): Promise<FreeSlot[]> =>
      (await call(`${SESSIONS_ENDPOINTS.freeTimes}?${freeTimesSearch(query)}`, freeTimesSchema))
        .slots,
    create: (input) => post(SESSIONS_ENDPOINTS.list, input),
    accept: (id) => post(SESSIONS_ENDPOINTS.accept(id)),
    decline: (id) => post(SESSIONS_ENDPOINTS.decline(id)),
    newTime: (id, startsAt) => post(SESSIONS_ENDPOINTS.newTime(id), { startsAt }),
    withdraw: async (id) => {
      await call(SESSIONS_ENDPOINTS.request(id), null, { method: 'DELETE' });
    },
    cancel: (id, input) => post(SESSIONS_ENDPOINTS.cancel(id), input),
    markNoShow: (id, userId) => post(SESSIONS_ENDPOINTS.noShow(id), { userId }),
    dispute: (id, message) => post(SESSIONS_ENDPOINTS.dispute(id), message ? { message } : {}),
  };
}
