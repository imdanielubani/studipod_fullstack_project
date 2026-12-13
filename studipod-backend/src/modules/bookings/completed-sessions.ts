import type { PrismaService } from '../../database/prisma.service';

/**
 * How many study sessions each candidate completed: a seat they accepted and kept (not
 * left, not an upheld no-show) in a session that is completed, or confirmed and past its end
 * (those are swept to completed lazily). One grouped query for everyone; people with none
 * are missing from the map.
 */
export async function completedSessionCounts(
  prisma: PrismaService,
  userIds: readonly string[],
  now: Date,
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const rows = await prisma.studySessionParticipant.groupBy({
    by: ['userId'],
    where: {
      userId: { in: [...new Set(userIds)] },
      response: 'ACCEPTED',
      leftAt: null,
      OR: [{ noShowAt: null }, { noShowReversedAt: { not: null } }],
      session: {
        OR: [{ status: 'COMPLETED' }, { status: 'CONFIRMED', endsAt: { lte: now } }],
      },
    },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.userId, row._count._all]));
}
