import type { Prisma } from '../../database/prisma/generated/client';

type Tx = Prisma.TransactionClient;

/** Statuses a session can still be cancelled from. */
const OPEN_STATUSES = ['PROPOSED', 'CONFIRMED'] as const;
type OpenStatus = (typeof OPEN_STATUSES)[number];

/**
 * Cancels a session for everyone on behalf of StudiPod: reason "admin", never late and
 * never a strike, with the administrator's note on the timeline. Returns false when the
 * session changed in the meantime (it is no longer in `status`).
 */
export async function adminCancelIn(
  tx: Tx,
  session: { readonly id: string; readonly status: string },
  administratorId: string,
  note: string,
  now: Date,
): Promise<boolean> {
  const changed = await tx.studySession.updateMany({
    where: { id: session.id, status: session.status as OpenStatus },
    data: {
      status: 'CANCELLED',
      cancelledAt: now,
      cancelledById: null,
      cancelledByAdminId: administratorId,
      cancelReason: 'ADMIN',
      cancelMessage: null,
      cancelIsLate: false,
      pendingStartsAt: null,
      pendingEndsAt: null,
      pendingProposedById: null,
      pendingProposedAt: null,
    },
  });
  if (changed.count === 0) return false;
  await tx.studySessionEvent.create({
    data: { sessionId: session.id, kind: 'CANCELLED', actorAdminId: administratorId, note },
  });
  return true;
}

/**
 * Takes a suspended or blocked candidate out of every session that hasn't finished.
 * Sessions they organise, or that would be left with fewer than two people, are cancelled
 * for everyone by StudiPod ({@link adminCancelIn}). In a bigger group they only leave, the
 * way a non-organiser leaving works, and the session carries on. Nobody gets a strike.
 * Returns how many sessions were cancelled for everyone and how many they left.
 */
export async function removeFromOpenSessionsIn(
  tx: Tx,
  userId: string,
  administratorId: string,
  note: string,
  now: Date,
): Promise<{ cancelled: number; left: number; cancelledIds: string[]; leftIds: string[] }> {
  const sessions = await tx.studySession.findMany({
    where: {
      status: { in: [...OPEN_STATUSES] },
      endsAt: { gt: now },
      participants: { some: { userId, leftAt: null, response: { not: 'DECLINED' } } },
    },
    select: {
      id: true,
      status: true,
      participants: { select: { userId: true, role: true, response: true, leftAt: true } },
    },
  });
  const cancelledIds: string[] = [];
  const leftIds: string[] = [];
  for (const session of sessions) {
    const seat = session.participants.find((item) => item.userId === userId);
    if (!seat) continue;
    const others = session.participants.filter(
      (item) => item.userId !== userId && !item.leftAt && item.response !== 'DECLINED',
    );
    if (seat.role === 'ORGANISER' || others.length < 2) {
      if (await adminCancelIn(tx, session, administratorId, note, now)) {
        cancelledIds.push(session.id);
      }
      continue;
    }
    await tx.studySessionParticipant.update({
      where: { sessionId_userId: { sessionId: session.id, userId } },
      data: { leftAt: now },
    });
    await tx.studySessionEvent.create({
      data: {
        sessionId: session.id,
        kind: 'CANCELLED',
        actorAdminId: administratorId,
        note,
        data: { left: true, userId },
      },
    });
    leftIds.push(session.id);
  }
  return { cancelled: cancelledIds.length, left: leftIds.length, cancelledIds, leftIds };
}
