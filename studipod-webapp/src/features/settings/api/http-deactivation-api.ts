import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { DEACTIVATION_REASONS, type DeactivationApi, type DeactivationRequest } from './contract';

/** Account deactivation route of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const DEACTIVATION_ENDPOINT = '/account/deactivation-request';

const isoDate = z.iso.datetime({ offset: true });

export const deactivationSchema: z.ZodType<DeactivationRequest> = z.object({
  status: z.enum(['none', 'pending', 'declined']),
  needsPassword: z.boolean(),
  reason: z.enum(DEACTIVATION_REASONS).optional(),
  details: z.string().nullable().optional(),
  requestedAt: isoDate.optional(),
  answerBy: isoDate.optional(),
  decidedAt: isoDate.nullable().optional(),
  declineMessage: z.string().nullable().optional(),
});

export function createHttpDeactivationApi(baseUrl: string): DeactivationApi {
  return {
    current: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, DEACTIVATION_ENDPOINT, { schema: deactivationSchema, accessToken }),
      ),

    request: (input) =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, DEACTIVATION_ENDPOINT, {
          method: 'POST',
          schema: deactivationSchema,
          body: input,
          accessToken,
        }),
      ),

    cancel: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, DEACTIVATION_ENDPOINT, {
          method: 'DELETE',
          schema: null,
          accessToken,
        }),
      ),
  };
}
