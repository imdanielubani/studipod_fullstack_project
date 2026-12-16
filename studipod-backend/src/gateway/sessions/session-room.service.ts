import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { BookingSettingsService } from '../../modules/bookings/booking-settings.service';
import { joinOpensAt } from '../../modules/bookings/session-rules';
import { NOTIFICATION_RULES } from '../../modules/notifications/notifications.constants';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { notAllowed, roomClosed, sessionNotFound } from './sessions.errors';

export interface RoomJoinView {
  /** When this person first joined the room for this session. */
  readonly joinedAt: string;
  /** False when they had joined before (a reload, another device). */
  readonly isFirstJoin: boolean;
}

/**
 * The session room: records that a participant joined (the first time only), so the others
 * who haven't joined by 2 minutes after the start hear "your partner is waiting". The video
 * room itself calls this when it opens; it never fails because of a notification.
 */
@Injectable()
export class SessionRoomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: BookingSettingsService,
    private readonly producer: NotificationsProducer,
  ) {}

  async join(userId: string, sessionId: string, now = new Date()): Promise<RoomJoinView> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: {
        status: true,
        startsAt: true,
        endsAt: true,
        participants: {
          where: { userId },
          select: { response: true, leftAt: true, roomJoinedAt: true },
        },
      },
    });
    const seat = session?.participants[0];
    if (!session || !seat) throw sessionNotFound();
    if (seat.response !== 'ACCEPTED' || seat.leftAt) {
      throw notAllowed('You aren’t booked into this session.');
    }
    const opensAt = joinOpensAt(session.startsAt, await this.settings.current());
    if (session.status !== 'CONFIRMED' || now < opensAt || now >= session.endsAt) {
      throw roomClosed(opensAt);
    }
    if (seat.roomJoinedAt) {
      return { joinedAt: seat.roomJoinedAt.toISOString(), isFirstJoin: false };
    }
    // Only the first join counts, also when two devices join at once.
    const { count } = await this.prisma.studySessionParticipant.updateMany({
      where: { sessionId, userId, roomJoinedAt: null },
      data: { roomJoinedAt: now },
    });
    if (count === 0) {
      const again = await this.prisma.studySessionParticipant.findUnique({
        where: { sessionId_userId: { sessionId, userId } },
        select: { roomJoinedAt: true },
      });
      return { joinedAt: (again?.roomJoinedAt ?? now).toISOString(), isFirstJoin: false };
    }
    const checkAt = new Date(
      Math.max(now.getTime(), session.startsAt.getTime()) +
        NOTIFICATION_RULES.partnerWaitingAfterMs,
    );
    await this.producer.partnerWaiting({ sessionId, userId }, checkAt, now);
    return { joinedAt: now.toISOString(), isFirstJoin: true };
  }
}
