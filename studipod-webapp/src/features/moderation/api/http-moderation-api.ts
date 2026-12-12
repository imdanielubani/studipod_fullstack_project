import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  APPEAL_STATUSES,
  NOTICE_KINDS,
  REASON_CATEGORIES,
  REPORT_OUTCOMES,
  type AccountStanding,
  type ModerationApi,
  type Notice,
  type TokenDecision,
} from './contract';

/** Moderation routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const MODERATION_ENDPOINTS = {
  me: '/moderation/me',
  appeals: '/moderation/appeals',
  tokenAppeals: '/moderation/appeals/by-token',
  seen: (id: string) => `/moderation/notices/${encodeURIComponent(id)}/seen`,
} as const;

const isoDate = z.iso.datetime({ offset: true });

export const noticeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(NOTICE_KINDS),
  reasonCategory: z.enum(REASON_CATEGORIES),
  createdAt: isoDate,
  endsAt: isoDate.nullable(),
  appealBy: isoDate,
  canAppeal: z.boolean(),
  appeal: z
    .object({
      status: z.enum(APPEAL_STATUSES),
      createdAt: isoDate,
      answeredAt: isoDate.nullable(),
    })
    .nullable(),
  seenAt: isoDate.nullable(),
  isChanged: z.boolean(),
}) satisfies z.ZodType<Notice>;

export const standingSchema = z.object({
  restriction: z.object({ until: isoDate, reasonCategory: z.enum(REASON_CATEGORIES) }).nullable(),
  notices: z.array(noticeSchema),
  reportUpdates: z.array(
    z.object({ id: z.string().min(1), at: isoDate, outcome: z.enum(REPORT_OUTCOMES) }),
  ),
}) satisfies z.ZodType<AccountStanding>;

export const tokenDecisionSchema = z.object({
  kind: z.enum(NOTICE_KINDS),
  reasonCategory: z.enum(REASON_CATEGORIES),
  createdAt: isoDate,
  appealBy: isoDate,
  alreadyAppealed: z.boolean(),
  supportEmail: z.string().min(3),
}) satisfies z.ZodType<TokenDecision>;

export function createHttpModerationApi(baseUrl: string): ModerationApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );

  return {
    standing: () => call(MODERATION_ENDPOINTS.me, standingSchema),
    markSeen: async (noticeId) => {
      await call(MODERATION_ENDPOINTS.seen(noticeId), null, { method: 'POST' });
    },
    appeal: (decisionId, message) =>
      call(MODERATION_ENDPOINTS.appeals, noticeSchema, {
        method: 'POST',
        body: { decisionId, message },
      }),
    // The two token calls are public: suspended and blocked people can't sign in.
    tokenDecision: (token) =>
      apiRequest(
        baseUrl,
        `${MODERATION_ENDPOINTS.tokenAppeals}?token=${encodeURIComponent(token)}`,
        { schema: tokenDecisionSchema },
      ),
    appealWithToken: async (token, message) => {
      await apiRequest(baseUrl, MODERATION_ENDPOINTS.tokenAppeals, {
        method: 'POST',
        body: { token, message },
        schema: null,
      });
    },
  };
}
