import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  FEEDBACK_REPORT_REASONS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  type FeedbackApi,
  type FeedbackInput,
  type FeedbackState,
} from './contract';

/** Feedback routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const FEEDBACK_ENDPOINTS = {
  feedback: (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}/feedback`,
} as const;

const isoDate = z.iso.datetime({ offset: true });

const partnerSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  firstName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
});

const givenSchema = z.object({
  rating: z.number().int().min(1).max(5),
  tags: z.array(z.enum(FEEDBACK_TAGS)),
  comment: z.string().nullable(),
  studyAgain: z.boolean().nullable(),
  reported: z.boolean(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const feedbackStateSchema = z.object({
  sessionId: z.string().min(1),
  status: z.enum(FEEDBACK_STATUSES),
  canGive: z.boolean(),
  canEdit: z.boolean(),
  closesAt: isoDate.nullable(),
  editableUntil: isoDate.nullable(),
  session: z.object({
    id: z.string().min(1),
    title: z.string(),
    subject: z.string(),
    startsAt: isoDate,
    endsAt: isoDate,
    minutes: z.number().int().positive(),
  }),
  partners: z.array(partnerSchema),
  feedback: givenSchema.nullable(),
  options: z.object({
    // A tag or reason this app doesn't know yet is left out rather than failing the page.
    tags: z
      .array(z.string())
      .transform((tags) =>
        tags.filter((tag): tag is FeedbackState['options']['tags'][number] =>
          (FEEDBACK_TAGS as readonly string[]).includes(tag),
        ),
      ),
    ratingMax: z.number().int().positive(),
    maxTags: z.number().int().nonnegative(),
    commentMax: z.number().int().positive(),
    reportReasons: z
      .array(z.string())
      .transform((reasons) =>
        reasons.filter((reason): reason is FeedbackState['options']['reportReasons'][number] =>
          (FEEDBACK_REPORT_REASONS as readonly string[]).includes(reason),
        ),
      ),
    reportDetailsMax: z.number().int().positive(),
  }),
}) satisfies z.ZodType<FeedbackState, unknown>;

export function createHttpFeedbackApi(baseUrl: string): FeedbackApi {
  const call = (path: string, init: { method?: 'GET' | 'POST' | 'PUT'; body?: FeedbackInput }) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema: feedbackStateSchema, accessToken }),
    );

  return {
    get: (sessionId) => call(FEEDBACK_ENDPOINTS.feedback(sessionId), {}),
    give: (sessionId, input) =>
      call(FEEDBACK_ENDPOINTS.feedback(sessionId), { method: 'POST', body: input }),
    edit: (sessionId, input) =>
      call(FEEDBACK_ENDPOINTS.feedback(sessionId), { method: 'PUT', body: input }),
  };
}
