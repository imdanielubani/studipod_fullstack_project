import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ChatPresence } from '../../websocket/presence';
import { isDirect, otherMember } from '../conversations/conversation-pair';

/** Online status as Messages shows it: "Online", else "Last seen …" (null when never seen). */
export interface PresenceView {
  readonly isOnline: boolean;
  readonly lastSeenAt: string | null;
}

/** What the views need to know about each other person. */
export interface PresencePerson {
  readonly id: string;
  readonly showOnlineStatus: boolean;
  readonly lastSeenAt: Date | null;
}

/**
 * Online status and typing in Messages. Shown only between two people who both share their
 * status (turning yours off hides everyone else's from you too) and who haven't blocked
 * each other. Used by the API and by the WebSocket gateway process.
 */
@Injectable()
export class MessagePresenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: ChatPresence,
  ) {}

  async showsOnline(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { showOnlineStatus: true },
    });
    return user?.showOnlineStatus ?? true;
  }

  async setShowsOnline(userId: string, showOnline: boolean): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { showOnlineStatus: showOnline },
    });
  }

  /**
   * Each person's status as `viewerId` may see it: null when either of them hides theirs
   * or one blocked the other.
   */
  async viewsFor(
    viewerId: string,
    people: readonly PresencePerson[],
    blockedWith: ReadonlySet<string>,
  ): Promise<Map<string, PresenceView | null>> {
    const views = new Map<string, PresenceView | null>();
    if (people.length === 0) return views;
    const viewerShows = await this.showsOnline(viewerId);
    const visible = people.filter(
      (person) => viewerShows && person.showOnlineStatus && !blockedWith.has(person.id),
    );
    const online = await this.presence.onlineOf(visible.map((person) => person.id));
    for (const person of people) views.set(person.id, null);
    for (const person of visible) {
      views.set(person.id, {
        isOnline: online.has(person.id),
        lastSeenAt: person.lastSeenAt?.toISOString() ?? null,
      });
    }
    return views;
  }

  /** Stamps "last seen" when an app connection opens or closes. */
  async touchLastSeen(userId: string, at: Date = new Date()): Promise<void> {
    await this.prisma.user.updateMany({ where: { id: userId }, data: { lastSeenAt: at } });
  }

  /** Everyone `userId` has a conversation with: they hear when this person's status changes. */
  async audience(userId: string): Promise<string[]> {
    const rows = await this.prisma.conversation.findMany({
      // Not across a message request that hasn't been accepted.
      where: {
        AND: [
          { OR: [{ userAId: userId }, { userBId: userId }] },
          { OR: [{ requesterId: null }, { acceptedAt: { not: null } }] },
        ],
      },
      select: { userAId: true, userBId: true },
    });
    // Study group chats show no online status, so their members aren't told.
    return [...new Set(rows.filter(isDirect).map((row) => otherMember(row, userId)))];
  }

  /**
   * Who hears that `userId` is typing in `conversationId`: the other person, when both are in
   * it, they are still partners (or accepted a message request) and neither blocked the
   * other. Null otherwise, so a request waiting for an answer shows no typing. Study group
   * chats have no typing (they have no pair).
   */
  async typingRecipient(userId: string, conversationId: string): Promise<string | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id: conversationId, OR: [{ userAId: userId }, { userBId: userId }] },
      select: { userAId: true, userBId: true, acceptedAt: true },
    });
    if (!row || !isDirect(row)) return null;
    const otherId = otherMember(row, userId);
    const [partnership, blocks] = await Promise.all([
      this.prisma.partnership.findFirst({
        where: { userAId: row.userAId, userBId: row.userBId, endedAt: null },
        select: { userAId: true },
      }),
      this.prisma.userBlock.count({
        where: {
          OR: [
            { blockerId: userId, blockedId: otherId },
            { blockerId: otherId, blockedId: userId },
          ],
        },
      }),
    ]);
    return (partnership || row.acceptedAt) && blocks === 0 ? otherId : null;
  }
}
