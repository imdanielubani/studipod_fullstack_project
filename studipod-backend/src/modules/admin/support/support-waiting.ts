import type { PrismaService } from '../../../database/prisma.service';
import { SupportTicketStatus } from '../../../database/prisma/generated/client';

/**
 * The Support badge (and the dashboard's Pending tickets): open, not answered yet and not
 * assigned. Shared by the summary endpoint and the `support:summary` socket event.
 */
export function countWaitingFirstReply(prisma: PrismaService): Promise<number> {
  return prisma.supportTicket.count({
    where: { status: SupportTicketStatus.OPEN, firstRespondedAt: null, assignedToId: null },
  });
}
