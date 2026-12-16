import type { Prisma } from '../../database/prisma/generated/client';

/** PrismaService or a transaction: anything that can delete push subscriptions. */
export interface PushSubscriptionTable {
  readonly pushSubscription: {
    deleteMany(args: { where: Prisma.PushSubscriptionWhereInput }): PromiseLike<{ count: number }>;
  };
}

/**
 * Which push subscriptions go after sessions end: every browser of this person whose session
 * has ended, and with `includeUnlinked` also the ones saved before subscriptions remembered
 * their session (used when every other session ends, so an old browser can't keep getting
 * push; the browser still signed in links its subscription again on its next start).
 */
export function endedSessionsPushFilter(
  userId: string,
  { includeUnlinked }: { readonly includeUnlinked: boolean },
): Prisma.PushSubscriptionWhereInput {
  const ended: Prisma.PushSubscriptionWhereInput = {
    session: { is: { revokedAt: { not: null } } },
  };
  return { userId, OR: includeUnlinked ? [ended, { sessionId: null }] : [ended] };
}

/**
 * Stops push to the browsers whose session just ended. Call it in the same transaction (or
 * right after) the sessions are revoked. Returns how many subscriptions were removed.
 */
export async function forgetPushOfEndedSessions(
  db: PushSubscriptionTable,
  userId: string,
  options: { readonly includeUnlinked: boolean },
): Promise<number> {
  const { count } = await db.pushSubscription.deleteMany({
    where: endedSessionsPushFilter(userId, options),
  });
  return count;
}

/**
 * Push subscriptions that may still receive push: saved before sessions were remembered, or
 * whose session is still signed in.
 */
export const LIVE_SESSION_PUSH_FILTER: Prisma.PushSubscriptionWhereInput = {
  OR: [{ sessionId: null }, { session: { is: { revokedAt: null } } }],
};
