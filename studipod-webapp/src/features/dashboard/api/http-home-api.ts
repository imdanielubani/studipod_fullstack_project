import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { PROFILE_ITEMS, type HomeApi, type HomeSummary } from './contract';

/** Home routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const HOME_ENDPOINTS = { summary: '/home' } as const;

const isoDate = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();

export const homeSummarySchema = z.object({
  week: z.object({ startsAt: isoDate, endsAt: isoDate, timeZone: z.string().min(1) }),
  sessionsThisWeek: count,
  practiceMinutesThisWeek: count,
  profile: z.object({
    completion: z.number().int().min(0).max(100),
    // Items a newer server adds are dropped rather than failing the whole of Home.
    missing: z
      .array(z.string())
      .transform((items) =>
        items.filter((item): item is HomeSummary['profile']['missing'][number] =>
          (PROFILE_ITEMS as readonly string[]).includes(item),
        ),
      ),
  }),
}) satisfies z.ZodType<HomeSummary, unknown>;

export function createHttpHomeApi(baseUrl: string): HomeApi {
  return {
    summary: () =>
      withAccessToken(baseUrl, (accessToken) =>
        apiRequest(baseUrl, HOME_ENDPOINTS.summary, { schema: homeSummarySchema, accessToken }),
      ),
  };
}
