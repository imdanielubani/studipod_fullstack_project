import { z } from 'zod';

import { getApiBaseUrl } from '@/config/env';
import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { sessionsSource } from './index';

/** What `POST /v1/sessions/:id/room/join` answers. */
export type RoomJoin = {
  /** When this person first joined the room for this session. */
  joinedAt: string;
  /** False when they had joined before (a reload or another device). */
  isFirstJoin: boolean;
};

const roomJoinSchema = z.object({
  joinedAt: z.string(),
  isFirstJoin: z.boolean(),
}) satisfies z.ZodType<RoomJoin>;

export const roomJoinPath = (sessionId: string) =>
  `/sessions/${encodeURIComponent(sessionId)}/room/join`;

/**
 * Tells the API this person joined the session room, so a partner who hasn't joined 2
 * minutes after the start hears "your partner is waiting". Only the real API records it;
 * the sample and mock answer null. Never throws: joining the room must not depend on it.
 */
export async function joinSessionRoom(sessionId: string): Promise<RoomJoin | null> {
  if (sessionsSource() !== 'http') return null;
  try {
    const baseUrl = getApiBaseUrl();
    if (!baseUrl) return null;
    return await withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, roomJoinPath(sessionId), {
        method: 'POST',
        schema: roomJoinSchema,
        accessToken,
      }),
    );
  } catch {
    return null;
  }
}
