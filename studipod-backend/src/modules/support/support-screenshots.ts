import type { PrismaService } from '../../database/prisma.service';
import { SupportTicketMessageKind } from '../../database/prisma/generated/client';

export interface StoredScreenshot {
  readonly contentType: string;
  readonly data: Uint8Array;
}

/**
 * A screenshot on a ticket: the original message's (messageId is the ticket id) or one the
 * candidate added to a reply. `userId` limits it to that candidate's own tickets. Null when
 * there is none. Screenshots live in the database, never in public storage.
 */
export async function findTicketScreenshot(
  prisma: PrismaService,
  ticketId: string,
  messageId: string,
  userId?: string,
): Promise<StoredScreenshot | null> {
  if (messageId === ticketId) {
    const row = await prisma.supportTicketScreenshot.findFirst({
      where: { ticketId, ...(userId ? { ticket: { userId } } : {}) },
      select: { contentType: true, data: true },
    });
    return row;
  }
  return prisma.supportTicketMessageScreenshot.findFirst({
    where: {
      messageId,
      message: {
        ticketId,
        kind: SupportTicketMessageKind.CANDIDATE,
        ...(userId ? { ticket: { userId } } : {}),
      },
    },
    select: { contentType: true, data: true },
  });
}
